-- LẠNG — M2 RPCs: commit_meal & commit_custom_food
-- Tất cả RPC dùng security invoker (RLS áp dụng đầy đủ), chạy atomic trong 1 transaction,
-- chống trùng bằng p_client_id, và lưu bản chụp macro tại thời điểm ghi.
-- Logic ghi `pending` vào `missing_food_queue` đặt trong `commit_meal` (chỉ ghi khi user
-- xác nhận lưu dòng có cờ `ai_estimate` hoặc source = 'ai_estimate') để tránh rác DB khi hủy thẻ.

create or replace function public.commit_meal(
  p_client_id uuid,
  p_eaten_at timestamptz default now(),
  p_meal_slot text default null,
  p_input_kind text default 'text',
  p_transcript text default null,
  p_was_edited boolean default false,
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_meal_id uuid;
  v_existing record;
  v_item jsonb;
  v_total_kcal numeric(8,2) := 0;
  v_total_protein numeric(7,2) := 0;
  v_total_carb numeric(7,2) := 0;
  v_total_fat numeric(7,2) := 0;
  v_item_count int := 0;
  v_missing_queued int := 0;

  v_food_id uuid;
  v_pot_id uuid;
  v_display_name text;
  v_raw_name text;
  v_state text;
  v_grams numeric(8,2);
  v_portion_fraction numeric(5,4);
  v_kcal numeric(8,2);
  v_protein numeric(7,2);
  v_carb numeric(7,2);
  v_fat numeric(7,2);
  v_source text;
  v_confidence numeric(3,2);
  v_flags text[];
  v_ai_estimate jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_client_id is null then
    raise exception 'p_client_id is required' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'p_items must be a non-empty JSON array' using errcode = '22023';
  end if;

  -- Tính tổng bản chụp macro từ danh sách món
  select
    coalesce(round(sum(coalesce((elem->>'kcal')::numeric, 0)), 2), 0),
    coalesce(round(sum(coalesce((elem->>'protein_g')::numeric, 0)), 2), 0),
    coalesce(round(sum(coalesce((elem->>'carb_g')::numeric, 0)), 2), 0),
    coalesce(round(sum(coalesce((elem->>'fat_g')::numeric, 0)), 2), 0)
  into v_total_kcal, v_total_protein, v_total_carb, v_total_fat
  from jsonb_array_elements(p_items) as elem;

  -- Chèn meal_logs với idempotency (unique user_id, client_id)
  insert into public.meal_logs (
    user_id,
    eaten_at,
    meal_slot,
    input_kind,
    transcript,
    total_kcal,
    total_protein_g,
    total_carb_g,
    total_fat_g,
    was_edited,
    client_id
  )
  values (
    v_uid,
    coalesce(p_eaten_at, now()),
    p_meal_slot,
    coalesce(p_input_kind, 'text'),
    p_transcript,
    v_total_kcal,
    v_total_protein,
    v_total_carb,
    v_total_fat,
    coalesce(p_was_edited, false),
    p_client_id
  )
  on conflict (user_id, client_id) do nothing
  returning id into v_meal_id;

  -- Nếu client_id đã tồn tại -> trả bản ghi cũ, không chèn trùng meal_log_items hay cộng lại nồi
  if v_meal_id is null then
    select id, total_kcal, total_protein_g, total_carb_g, total_fat_g
    into v_existing
    from public.meal_logs
    where user_id = v_uid and client_id = p_client_id;

    if not found then
      raise exception 'Failed to resolve deduplicated meal_log for client_id %', p_client_id;
    end if;

    return jsonb_build_object(
      'meal_log_id', v_existing.id,
      'deduplicated', true,
      'total_kcal', v_existing.total_kcal,
      'total_protein_g', v_existing.total_protein_g,
      'total_carb_g', v_existing.total_carb_g,
      'total_fat_g', v_existing.total_fat_g
    );
  end if;

  -- Chèn từng dòng món, cộng dồn consumed_fraction nếu ăn từ Nồi, và đẩy món ai_estimate vào hàng đợi
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_food_id := nullif(trim(coalesce(v_item->>'food_id', '')), '')::uuid;
    v_pot_id := nullif(trim(coalesce(v_item->>'pot_id', '')), '')::uuid;
    v_display_name := trim(coalesce(v_item->>'display_name', ''));
    v_raw_name := coalesce(nullif(trim(coalesce(v_item->>'raw_name', '')), ''), v_display_name);
    v_state := coalesce(nullif(trim(coalesce(v_item->>'state', '')), ''), 'cooked');
    v_grams := nullif(v_item->>'grams', '')::numeric;
    v_portion_fraction := nullif(v_item->>'portion_fraction', '')::numeric;
    v_kcal := round(coalesce((v_item->>'kcal')::numeric, 0), 2);
    v_protein := round(coalesce((v_item->>'protein_g')::numeric, 0), 2);
    v_carb := round(coalesce((v_item->>'carb_g')::numeric, 0), 2);
    v_fat := round(coalesce((v_item->>'fat_g')::numeric, 0), 2);
    v_source := coalesce(nullif(trim(coalesce(v_item->>'source', '')), ''), 'user');
    v_confidence := coalesce((v_item->>'confidence')::numeric, 1.00);

    if v_display_name = '' then
      raise exception 'Each item must have a non-empty display_name' using errcode = '22023';
    end if;

    if jsonb_typeof(v_item->'flags') = 'array' then
      select coalesce(array_agg(f), '{}'::text[])
      into v_flags
      from jsonb_array_elements_text(v_item->'flags') as f;
    else
      v_flags := '{}'::text[];
    end if;

    insert into public.meal_log_items (
      meal_log_id,
      food_id,
      pot_id,
      display_name,
      state,
      grams,
      portion_fraction,
      kcal,
      protein_g,
      carb_g,
      fat_g,
      source,
      confidence,
      flags
    )
    values (
      v_meal_id,
      v_food_id,
      v_pot_id,
      v_display_name,
      v_state,
      v_grams,
      v_portion_fraction,
      v_kcal,
      v_protein,
      v_carb,
      v_fat,
      v_source,
      v_confidence,
      v_flags
    );

    v_item_count := v_item_count + 1;

    -- Nếu là dòng ăn từ Nồi -> cộng dồn consumed_fraction (RLS đảm bảo chỉ cập nhật nồi của mình)
    if v_pot_id is not null and v_portion_fraction is not null and v_portion_fraction > 0 then
      update public.pots
      set consumed_fraction = consumed_fraction + v_portion_fraction
      where id = v_pot_id and user_id = v_uid;
    end if;

    -- Chỉ ghi vào missing_food_queue khi user xác nhận lưu dòng có cờ ai_estimate
    if ('ai_estimate' = any(v_flags) or v_source = 'ai_estimate') and v_raw_name <> '' then
      if not exists (
        select 1
        from public.missing_food_queue q
        where q.user_id = v_uid
          and q.raw_norm = public.vn_norm(v_raw_name)
          and q.status = 'pending'
      ) then
        v_ai_estimate := jsonb_build_object(
          'display_name', v_display_name,
          'state', v_state,
          'grams', v_grams,
          'kcal', v_kcal,
          'protein_g', v_protein,
          'carb_g', v_carb,
          'fat_g', v_fat,
          'kcal_per_100g', case when v_grams is not null and v_grams > 0 then round((v_kcal * 100.0 / v_grams)::numeric, 2) else null end,
          'protein_per_100g', case when v_grams is not null and v_grams > 0 then round((v_protein * 100.0 / v_grams)::numeric, 2) else null end,
          'carb_per_100g', case when v_grams is not null and v_grams > 0 then round((v_carb * 100.0 / v_grams)::numeric, 2) else null end,
          'fat_per_100g', case when v_grams is not null and v_grams > 0 then round((v_fat * 100.0 / v_grams)::numeric, 2) else null end
        );

        insert into public.missing_food_queue (
          user_id,
          raw_name,
          context,
          ai_estimate,
          status
        )
        values (
          v_uid,
          v_raw_name,
          p_transcript,
          v_ai_estimate,
          'pending'
        );

        v_missing_queued := v_missing_queued + 1;
      end if;
    end if;
  end loop;

  return jsonb_build_object(
    'meal_log_id', v_meal_id,
    'deduplicated', false,
    'total_kcal', v_total_kcal,
    'total_protein_g', v_total_protein,
    'total_carb_g', v_total_carb,
    'total_fat_g', v_total_fat,
    'item_count', v_item_count,
    'missing_queued', v_missing_queued
  );
end;
$$;

grant execute on function public.commit_meal(uuid, timestamptz, text, text, text, boolean, jsonb)
  to authenticated;


create or replace function public.commit_custom_food(
  p_client_id uuid,
  p_food jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_food_id uuid;
  v_existing record;
  v_name_vi text;
  v_kind text;
  v_state text;
  v_source text;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_client_id is null then
    raise exception 'p_client_id is required' using errcode = '22023';
  end if;

  if p_food is null or jsonb_typeof(p_food) <> 'object' then
    raise exception 'p_food must be a JSON object' using errcode = '22023';
  end if;

  v_name_vi := trim(coalesce(p_food->>'name_vi', ''));
  if v_name_vi = '' then
    raise exception 'p_food.name_vi is required' using errcode = '22023';
  end if;

  v_kind := coalesce(nullif(trim(coalesce(p_food->>'kind', '')), ''), 'packaged');
  v_state := coalesce(nullif(trim(coalesce(p_food->>'state', '')), ''), 'na');
  v_source := coalesce(nullif(trim(coalesce(p_food->>'source', '')), ''), 'label');

  insert into public.foods (
    owner_id,
    name_vi,
    kind,
    state,
    kcal_per_100g,
    protein_per_100g,
    carb_per_100g,
    fat_per_100g,
    fiber_per_100g,
    edible_ratio,
    cooked_yield_factor,
    brand,
    serving_size_g,
    serving_label,
    source,
    confidence,
    verified,
    client_id
  )
  values (
    v_uid,
    v_name_vi,
    v_kind,
    v_state,
    round(coalesce((p_food->>'kcal_per_100g')::numeric, 0), 2),
    round(coalesce((p_food->>'protein_per_100g')::numeric, 0), 2),
    round(coalesce((p_food->>'carb_per_100g')::numeric, 0), 2),
    round(coalesce((p_food->>'fat_per_100g')::numeric, 0), 2),
    round(coalesce((p_food->>'fiber_per_100g')::numeric, 0), 2),
    coalesce((p_food->>'edible_ratio')::numeric, 1.000),
    nullif(p_food->>'cooked_yield_factor', '')::numeric,
    nullif(trim(coalesce(p_food->>'brand', '')), ''),
    nullif(p_food->>'serving_size_g', '')::numeric,
    nullif(trim(coalesce(p_food->>'serving_label', '')), ''),
    v_source,
    coalesce((p_food->>'confidence')::numeric, 1.00),
    false,
    p_client_id
  )
  on conflict (owner_id, client_id) do nothing
  returning id into v_food_id;

  if v_food_id is null then
    select id, name_vi, state, source
    into v_existing
    from public.foods
    where owner_id = v_uid and client_id = p_client_id;

    if not found then
      raise exception 'Failed to resolve deduplicated custom food for client_id %', p_client_id;
    end if;

    return jsonb_build_object(
      'food_id', v_existing.id,
      'deduplicated', true,
      'name_vi', v_existing.name_vi,
      'state', v_existing.state,
      'source', v_existing.source
    );
  end if;

  return jsonb_build_object(
    'food_id', v_food_id,
    'deduplicated', false,
    'name_vi', v_name_vi,
    'state', v_state,
    'source', v_source
  );
end;
$$;

grant execute on function public.commit_custom_food(uuid, jsonb)
  to authenticated;
