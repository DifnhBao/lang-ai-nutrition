-- LẠNG — M6 RPC: commit_pantry (Tủ đồ + tự động học alias viết tắt hóa đơn receipt_abbrev)
-- Dùng security invoker để giữ nguyên toàn bộ RLS trên pantry_items và food_aliases,
-- chạy atomic trong 1 transaction, chống trùng từng dòng theo unique (user_id, client_id).
--
-- Ghi chú RLS đã kiểm tra từ 20261125000001_init_schema.sql:
--   - public.pantry_items có policy "pantry_items_own" (for all to authenticated using/with check user_id = auth.uid())
--     -> đã cho phép user cập nhật `pantry_items.archived = true` trực tiếp từ app.
--   - public.food_aliases có policy "food_aliases_insert_own" (with check owner_id = auth.uid())
--     -> cho phép RPC security invoker tự thêm alias viết tắt thuộc sở hữu user.

create index if not exists idx_food_aliases_owner_food_norm
  on public.food_aliases (owner_id, food_id, alias_norm)
  where owner_id is not null;

create or replace function public.commit_pantry(
  p_store text default null,
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_store text;
  v_alias_store text;
  v_item jsonb;

  v_client_id uuid;
  v_food_id uuid;
  v_raw_label text;
  v_purchased_grams numeric(8,2);
  v_purchased_at timestamptz;
  v_learn_alias boolean;

  v_pantry_id uuid;
  v_existing_id uuid;
  v_alias_norm text;

  v_inserted_count int := 0;
  v_deduplicated_count int := 0;
  v_aliases_learned int := 0;
  v_pantry_item_ids uuid[] := '{}'::uuid[];
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'p_items must be a non-empty JSON array' using errcode = '22023';
  end if;

  v_store := nullif(trim(coalesce(p_store, '')), '');
  if v_store is not null and v_store not in ('bhx', 'maxidi', 'market', 'other') then
    raise exception 'Invalid p_store: %', v_store using errcode = '22023';
  end if;

  v_alias_store := case
    when v_store in ('bhx', 'maxidi') then v_store
    else null
  end;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_client_id := nullif(trim(coalesce(v_item->>'client_id', '')), '')::uuid;
    v_food_id := nullif(trim(coalesce(v_item->>'food_id', '')), '')::uuid;
    v_raw_label := nullif(trim(coalesce(v_item->>'raw_label', '')), '');
    v_purchased_grams := nullif(trim(coalesce(v_item->>'purchased_grams', '')), '')::numeric;
    v_purchased_at := coalesce(
      nullif(trim(coalesce(v_item->>'purchased_at', '')), '')::timestamptz,
      now()
    );
    v_learn_alias := coalesce((v_item->>'learn_receipt_alias')::boolean, false);

    if v_client_id is null then
      raise exception 'Each pantry item must have a valid client_id (UUID)' using errcode = '22023';
    end if;

    if v_food_id is null then
      raise exception 'Each pantry item must have a valid food_id (UUID)' using errcode = '22023';
    end if;

    if v_purchased_grams is not null then
      v_purchased_grams := round(v_purchased_grams, 2);
      if v_purchased_grams <= 0 then
        raise exception 'purchased_grams must be > 0' using errcode = '22023';
      end if;
    end if;

    -- Chèn vào pantry_items chống trùng theo unique (user_id, client_id)
    v_pantry_id := null;
    insert into public.pantry_items (
      user_id,
      food_id,
      raw_label,
      purchased_grams,
      store,
      purchased_at,
      archived,
      client_id
    )
    values (
      v_uid,
      v_food_id,
      v_raw_label,
      v_purchased_grams,
      v_store,
      v_purchased_at,
      false,
      v_client_id
    )
    on conflict (user_id, client_id) do nothing
    returning id into v_pantry_id;

    if v_pantry_id is not null then
      v_inserted_count := v_inserted_count + 1;
      v_pantry_item_ids := array_append(v_pantry_item_ids, v_pantry_id);

      -- Tự động học viết tắt hóa đơn cho user hiện tại nếu bật learn_receipt_alias
      if v_learn_alias and v_raw_label is not null then
        v_alias_norm := public.vn_norm(v_raw_label);
        if v_alias_norm <> '' then
          if not exists (
            select 1
            from public.food_aliases a
            where a.food_id = v_food_id
              and a.owner_id = v_uid
              and a.alias_norm = v_alias_norm
          ) then
            insert into public.food_aliases (
              food_id,
              owner_id,
              alias,
              kind,
              store
            )
            values (
              v_food_id,
              v_uid,
              v_raw_label,
              'receipt_abbrev',
              v_alias_store
            );
            v_aliases_learned := v_aliases_learned + 1;
          end if;
        end if;
      end if;
    else
      v_deduplicated_count := v_deduplicated_count + 1;

      select id
      into v_existing_id
      from public.pantry_items
      where user_id = v_uid and client_id = v_client_id;

      if v_existing_id is not null then
        v_pantry_item_ids := array_append(v_pantry_item_ids, v_existing_id);
      end if;
    end if;
  end loop;

  return jsonb_build_object(
    'inserted_count', v_inserted_count,
    'deduplicated_count', v_deduplicated_count,
    'aliases_learned', v_aliases_learned,
    'pantry_item_ids', to_jsonb(v_pantry_item_ids)
  );
end;
$$;

grant execute on function public.commit_pantry(text, jsonb)
  to authenticated;
