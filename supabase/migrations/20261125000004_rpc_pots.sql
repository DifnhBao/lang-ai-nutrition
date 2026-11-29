-- LẠNG — M4 RPCs: commit_pot & cập nhật commit_meal hỗ trợ Nồi (consumed_fraction + gram chín)
-- Tất cả RPC dùng security invoker (RLS áp dụng đầy đủ), chạy atomic trong 1 transaction,
-- chống trùng bằng p_client_id.

-- ============================================================================
-- 1. RPC commit_pot: ghi pots + pot_ingredients; học thói quen profiles.default_oil_g
-- ============================================================================
create or replace function public.commit_pot(
  p_client_id uuid,
  p_name text,
  p_cooking_method text default null,
  p_total_cooked_grams numeric default null,
  p_planned_servings numeric default null,
  p_ingredients jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_pot_id uuid;
  v_existing record;
  v_name text;
  v_method text;
  v_item jsonb;

  v_total_raw_grams numeric(8,2) := 0;
  v_total_kcal numeric(8,2) := 0;
  v_total_protein numeric(7,2) := 0;
  v_total_carb numeric(7,2) := 0;
  v_total_fat numeric(7,2) := 0;
  v_ingredient_count int := 0;

  v_food_id uuid;
  v_display_name text;
  v_raw_grams numeric(8,2);
  v_edible_grams numeric(8,2);
  v_kcal numeric(8,2);
  v_protein numeric(7,2);
  v_carb numeric(7,2);
  v_fat numeric(7,2);
  v_is_oil_suggestion boolean;
  v_oil_edited boolean;
  v_source text;
  v_confidence numeric(3,2);

  v_oil_candidate_grams numeric(5,1) := null;
  v_oil_explicitly_edited boolean := false;
  v_current_default_oil numeric(5,1);
  v_default_oil_updated boolean := false;
  v_new_default_oil numeric(5,1) := null;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_client_id is null then
    raise exception 'p_client_id is required' using errcode = '22023';
  end if;

  v_name := trim(coalesce(p_name, ''));
  if v_name = '' then
    raise exception 'p_name is required' using errcode = '22023';
  end if;

  if p_total_cooked_grams is not null and p_total_cooked_grams <= 0 then
    raise exception 'p_total_cooked_grams must be > 0' using errcode = '22023';
  end if;

  if p_planned_servings is not null and p_planned_servings <= 0 then
    raise exception 'p_planned_servings must be > 0' using errcode = '22023';
  end if;

  if p_ingredients is null or jsonb_typeof(p_ingredients) <> 'array' or jsonb_array_length(p_ingredients) = 0 then
    raise exception 'p_ingredients must be a non-empty JSON array' using errcode = '22023';
  end if;

  v_method := nullif(trim(coalesce(p_cooking_method, '')), '');

  -- Tính tổng khối lượng sống & bản chụp macro cả Nồi từ danh sách nguyên liệu
  select
    coalesce(round(sum(coalesce((elem->>'raw_grams')::numeric, 0)), 2), 0),
    coalesce(round(sum(coalesce((elem->>'kcal')::numeric, 0)), 2), 0),
    coalesce(round(sum(coalesce((elem->>'protein_g')::numeric, 0)), 2), 0),
    coalesce(round(sum(coalesce((elem->>'carb_g')::numeric, 0)), 2), 0),
    coalesce(round(sum(coalesce((elem->>'fat_g')::numeric, 0)), 2), 0)
  into v_total_raw_grams, v_total_kcal, v_total_protein, v_total_carb, v_total_fat
  from jsonb_array_elements(p_ingredients) as elem;

  -- Chèn bảng pots với idempotency (unique user_id, client_id)
  insert into public.pots (
    user_id,
    name,
    cooking_method,
    total_raw_grams,
    total_cooked_grams,
    planned_servings,
    consumed_fraction,
    total_kcal,
    total_protein_g,
    total_carb_g,
    total_fat_g,
    status,
    client_id
  )
  values (
    v_uid,
    v_name,
    v_method,
    v_total_raw_grams,
    case when p_total_cooked_grams is not null then round(p_total_cooked_grams, 2) else null end,
    case when p_planned_servings is not null then round(p_planned_servings, 2) else null end,
    0,
    v_total_kcal,
    v_total_protein,
    v_total_carb,
    v_total_fat,
    'active',
    p_client_id
  )
  on conflict (user_id, client_id) do nothing
  returning id into v_pot_id;

  -- Nếu p_client_id đã tồn tại -> trả lại bản ghi cũ, không chèn trùng pot_ingredients hay cập nhật lại default_oil_g
  if v_pot_id is null then
    select id, total_raw_grams, total_kcal, total_protein_g, total_carb_g, total_fat_g
    into v_existing
    from public.pots
    where user_id = v_uid and client_id = p_client_id;

    if not found then
      raise exception 'Failed to resolve deduplicated pot for client_id %', p_client_id;
    end if;

    return jsonb_build_object(
      'pot_id', v_existing.id,
      'deduplicated', true,
      'total_raw_grams', v_existing.total_raw_grams,
      'total_kcal', v_existing.total_kcal,
      'total_protein_g', v_existing.total_protein_g,
      'total_carb_g', v_existing.total_carb_g,
      'total_fat_g', v_existing.total_fat_g,
      'default_oil_updated', false,
      'new_default_oil_g', null
    );
  end if;

  -- Chèn từng dòng nguyên liệu trong Nồi
  for v_item in select * from jsonb_array_elements(p_ingredients)
  loop
    v_food_id := nullif(trim(coalesce(v_item->>'food_id', '')), '')::uuid;
    v_display_name := trim(coalesce(v_item->>'display_name', ''));
    v_raw_grams := round(nullif(v_item->>'raw_grams', '')::numeric, 2);
    v_edible_grams := round(coalesce(nullif(v_item->>'edible_grams', '')::numeric, v_raw_grams), 2);
    v_kcal := round(coalesce((v_item->>'kcal')::numeric, 0), 2);
    v_protein := round(coalesce((v_item->>'protein_g')::numeric, 0), 2);
    v_carb := round(coalesce((v_item->>'carb_g')::numeric, 0), 2);
    v_fat := round(coalesce((v_item->>'fat_g')::numeric, 0), 2);
    v_is_oil_suggestion := coalesce((v_item->>'is_oil_suggestion')::boolean, false);
    v_oil_edited := case when v_item ? 'oil_edited' then (v_item->>'oil_edited')::boolean else null end;
    v_source := coalesce(nullif(trim(coalesce(v_item->>'source', '')), ''), 'user');
    v_confidence := coalesce((v_item->>'confidence')::numeric, 1.00);

    if v_display_name = '' then
      raise exception 'Each pot ingredient must have a non-empty display_name' using errcode = '22023';
    end if;

    if v_raw_grams is null or v_raw_grams <= 0 then
      raise exception 'Each pot ingredient must have raw_grams > 0' using errcode = '22023';
    end if;

    if v_edible_grams is null or v_edible_grams <= 0 then
      raise exception 'Each pot ingredient must have edible_grams > 0' using errcode = '22023';
    end if;

    insert into public.pot_ingredients (
      pot_id,
      food_id,
      display_name,
      raw_grams,
      edible_grams,
      kcal,
      protein_g,
      carb_g,
      fat_g,
      is_oil_suggestion,
      source,
      confidence
    )
    values (
      v_pot_id,
      v_food_id,
      v_display_name,
      v_raw_grams,
      v_edible_grams,
      v_kcal,
      v_protein,
      v_carb,
      v_fat,
      v_is_oil_suggestion,
      v_source,
      v_confidence
    );

    v_ingredient_count := v_ingredient_count + 1;

    -- Ghi nhận dòng dầu ăn gợi ý được giữ lại để học thói quen nếu user có chỉnh lượng
    if v_is_oil_suggestion and v_raw_grams > 0 and (v_oil_edited is null or v_oil_edited = true) then
      v_oil_candidate_grams := round(v_raw_grams, 1);
      v_oil_explicitly_edited := coalesce(v_oil_edited, false);
    end if;
  end loop;

  -- Nếu người dùng giữ và chỉnh lượng dầu ăn gợi ý -> tự động cập nhật profiles.default_oil_g
  if v_oil_candidate_grams is not null then
    select default_oil_g
    into v_current_default_oil
    from public.profiles
    where user_id = v_uid;

    if not found then
      insert into public.profiles (user_id, default_oil_g)
      values (v_uid, v_oil_candidate_grams)
      on conflict (user_id) do update
        set default_oil_g = excluded.default_oil_g;
      v_default_oil_updated := true;
      v_new_default_oil := v_oil_candidate_grams;
    elsif v_oil_explicitly_edited or v_current_default_oil is distinct from v_oil_candidate_grams then
      update public.profiles
      set default_oil_g = v_oil_candidate_grams
      where user_id = v_uid;
      v_default_oil_updated := true;
      v_new_default_oil := v_oil_candidate_grams;
    end if;
  end if;

  return jsonb_build_object(
    'pot_id', v_pot_id,
    'deduplicated', false,
    'total_raw_grams', v_total_raw_grams,
    'total_kcal', v_total_kcal,
    'total_protein_g', v_total_protein,
    'total_carb_g', v_total_carb,
    'total_fat_g', v_total_fat,
    'ingredient_count', v_ingredient_count,
    'default_oil_updated', v_default_oil_updated,
    'new_default_oil_g', v_new_default_oil
  );
end;
$$;

grant execute on function public.commit_pot(uuid, text, text, numeric, numeric, jsonb)
  to authenticated;


-- ============================================================================
-- 2. Cập nhật RPC commit_meal: hỗ trợ đầy đủ pot_id + portion_fraction hoặc grams / total_cooked_grams
--    và cộng dồn pots.consumed_fraction atomic (chống cộng đúp khi replay p_client_id).
-- ============================================================================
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
  v_pot record;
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

  -- Nếu client_id đã tồn tại -> trả bản ghi cũ, không chèn trùng meal_log_items hay cộng đúp consumed_fraction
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

    -- Nếu ăn từ Nồi: khóa dòng pot thuộc user hiện tại, tính portion_fraction từ grams/total_cooked_grams nếu thiếu
    if v_pot_id is not null then
      select id, total_cooked_grams, consumed_fraction
      into v_pot
      from public.pots
      where id = v_pot_id and user_id = v_uid
      for update;

      if not found then
        raise exception 'Pot % not found or access denied', v_pot_id using errcode = '42501';
      end if;

      if v_grams is not null and v_grams <= 0 then
        v_grams := null;
      end if;

      if v_portion_fraction is null
         and v_grams is not null and v_grams > 0
         and v_pot.total_cooked_grams is not null and v_pot.total_cooked_grams > 0 then
        v_portion_fraction := round((v_grams / v_pot.total_cooked_grams)::numeric, 4);
      end if;

      if v_portion_fraction is not null then
        v_portion_fraction := round(v_portion_fraction, 4);
        if v_portion_fraction <= 0 then
          raise exception 'portion_fraction must be > 0' using errcode = '22023';
        end if;
      end if;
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

    -- Cộng dồn consumed_fraction atomic trong cùng transaction
    if v_pot_id is not null and v_portion_fraction is not null and v_portion_fraction > 0 then
      update public.pots
      set consumed_fraction = round(consumed_fraction + v_portion_fraction, 4)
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
