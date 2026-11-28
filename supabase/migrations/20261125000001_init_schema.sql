-- LẠNG — M1 Initial Schema, Extensions, Indexes, RLS, and Private Eval Bucket
-- Lưu ý Supabase Cloud: cài extensions vào schema `extensions` và gọi tường minh
-- `extensions.unaccent('extensions.unaccent'::regdictionary, t)` trong `vn_norm`
-- để hoạt động ổn định trong generated columns và khi search_path rỗng.

create schema if not exists extensions;

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists vector with schema extensions;

-- Chuẩn hóa chữ tiếng Việt: bỏ dấu + đưa về thường + xử lý chắc chữ đ/Đ.
-- IMMUTABLE để dùng được trong generated column và expression index.
create or replace function public.vn_norm(t text)
returns text
language sql
immutable
parallel safe
strict
set search_path = ''
as $$
  select trim(
    regexp_replace(
      replace(
        lower(extensions.unaccent('extensions.unaccent'::regdictionary, t)),
        'đ',
        'd'
      ),
      '\s+',
      ' ',
      'g'
    )
  );
$$;

-- Trigger helper cập nhật updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 13 BẢNG LÕI
-- ============================================================================

-- 1. Hồ sơ & mục tiêu người dùng
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  sex text check (sex in ('male', 'female')),
  birth_year int check (birth_year between 1930 and 2020),
  height_cm numeric(5,1) check (height_cm > 0),
  weight_kg numeric(5,2) check (weight_kg > 0),
  activity_level text check (activity_level in ('sedentary','light','moderate','active','very_active')),
  goal_direction text not null default 'gain' check (goal_direction in ('gain','maintain','lose')),
  target_kcal int not null default 2500 check (target_kcal >= 0),
  target_protein_g int not null default 140 check (target_protein_g >= 0),
  target_carb_g int not null default 320 check (target_carb_g >= 0),
  target_fat_g int not null default 70 check (target_fat_g >= 0),
  target_overridden boolean not null default false,
  portion_prefs jsonb not null default '{"bat_com_g": 180}'::jsonb,
  default_oil_g numeric(5,1) not null default 10.0 check (default_oil_g >= 0),
  reminder_times text[] not null default array['07:30','12:00','18:30'],
  tz text not null default 'Asia/Ho_Chi_Minh',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. Bảng thực phẩm (dùng chung khi owner_id IS NULL; món riêng khi owner_id = auth.uid())
create table public.foods (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  name_vi text not null,
  name_norm text generated always as (public.vn_norm(name_vi)) stored,
  kind text not null default 'ingredient' check (kind in ('ingredient','dish','packaged')),
  state text not null default 'raw' check (state in ('raw','cooked','na')),
  -- Dinh dưỡng trên 100g PHẦN ĂN ĐƯỢC
  kcal_per_100g numeric(7,2) not null check (kcal_per_100g >= 0),
  protein_per_100g numeric(6,2) not null check (protein_per_100g >= 0),
  carb_per_100g numeric(6,2) not null check (carb_per_100g >= 0),
  fat_per_100g numeric(6,2) not null check (fat_per_100g >= 0),
  fiber_per_100g numeric(6,2) not null default 0 check (fiber_per_100g >= 0),
  -- Quy đổi thực tế
  edible_ratio numeric(4,3) not null default 1.000 check (edible_ratio > 0 and edible_ratio <= 1),
  cooked_yield_factor numeric(4,3) check (cooked_yield_factor > 0),
  raw_food_id uuid references public.foods(id) on delete set null,
  -- Đồ đóng gói / nhãn (ảnh ①)
  brand text,
  serving_size_g numeric(7,2) check (serving_size_g > 0),
  serving_label text,
  -- Nguồn gốc & độ tin cậy (nguyên tắc #5)
  source text not null check (source in ('vn_fct','usda','label','ai_estimate','user')),
  source_ref text,
  confidence numeric(3,2) not null default 1.00 check (confidence between 0 and 1),
  verified boolean not null default false,
  -- Embedding đa ngôn ngữ 768 chiều
  embedding extensions.vector(768),
  client_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, client_id)
);

create trigger trg_foods_updated_at
  before update on public.foods
  for each row execute function public.set_updated_at();

-- 3. Tên đồng nghĩa, từ địa phương, viết tắt hóa đơn (BHX, Maxidi)
create table public.food_aliases (
  id uuid primary key default gen_random_uuid(),
  food_id uuid not null references public.foods(id) on delete cascade,
  owner_id uuid references auth.users(id) on delete cascade,
  alias text not null,
  alias_norm text generated always as (public.vn_norm(alias)) stored,
  kind text not null default 'synonym' check (kind in ('canonical','synonym','regional','receipt_abbrev')),
  store text check (store in ('bhx','maxidi')),
  created_at timestamptz not null default now()
);

-- 4. Từ điển đơn vị đo Việt Nam
create table public.portion_units (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  food_id uuid references public.foods(id) on delete cascade,
  unit_name text not null,
  unit_norm text generated always as (public.vn_norm(unit_name)) stored,
  grams numeric(7,2) not null check (grams > 0)
);

-- 5. Tủ đồ (nguyên liệu lẻ đã mua — v1 chưa trừ tồn kho)
create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  food_id uuid not null references public.foods(id) on delete restrict,
  raw_label text,
  purchased_grams numeric(8,2) check (purchased_grams > 0),
  store text check (store in ('bhx','maxidi','market','other')),
  purchased_at timestamptz not null default now(),
  archived boolean not null default false,
  client_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);

comment on column public.pantry_items.client_id is
  'UUID riêng cho từng món trong p_items của commit_pantry (không dùng chung cho cả hóa đơn) để tránh đụng unique (user_id, client_id).';

-- 6. Nồi (mẻ nấu từ nguyên liệu sống)
create table public.pots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  cooking_method text check (cooking_method in ('kho','xao','chien','luoc','canh','nuong','other')),
  total_raw_grams numeric(8,2) not null default 0 check (total_raw_grams >= 0),
  total_cooked_grams numeric(8,2) check (total_cooked_grams > 0),
  planned_servings numeric(5,2) check (planned_servings > 0),
  consumed_fraction numeric(5,4) not null default 0 check (consumed_fraction >= 0),
  total_kcal numeric(8,2) not null check (total_kcal >= 0),
  total_protein_g numeric(7,2) not null check (total_protein_g >= 0),
  total_carb_g numeric(7,2) not null check (total_carb_g >= 0),
  total_fat_g numeric(7,2) not null check (total_fat_g >= 0),
  status text not null default 'active' check (status in ('active','finished')),
  cooked_at timestamptz not null default now(),
  client_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);

-- 7. Nguyên liệu trong Nồi
create table public.pot_ingredients (
  id uuid primary key default gen_random_uuid(),
  pot_id uuid not null references public.pots(id) on delete cascade,
  food_id uuid references public.foods(id) on delete set null,
  display_name text not null,
  raw_grams numeric(8,2) not null check (raw_grams > 0),
  edible_grams numeric(8,2) not null check (edible_grams > 0),
  kcal numeric(8,2) not null check (kcal >= 0),
  protein_g numeric(7,2) not null check (protein_g >= 0),
  carb_g numeric(7,2) not null check (carb_g >= 0),
  fat_g numeric(7,2) not null check (fat_g >= 0),
  is_oil_suggestion boolean not null default false,
  source text not null check (source in ('vn_fct','usda','label','ai_estimate','user')),
  confidence numeric(3,2) not null default 1.00 check (confidence between 0 and 1)
);

-- 8. Nhật ký bữa ăn (bản chụp macro tại thời điểm ghi)
create table public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  eaten_at timestamptz not null default now(),
  meal_slot text check (meal_slot in ('breakfast','lunch','dinner','snack')),
  input_kind text not null check (input_kind in ('text','audio','image','quick_repeat','pot')),
  transcript text,
  total_kcal numeric(8,2) not null default 0 check (total_kcal >= 0),
  total_protein_g numeric(7,2) not null default 0 check (total_protein_g >= 0),
  total_carb_g numeric(7,2) not null default 0 check (total_carb_g >= 0),
  total_fat_g numeric(7,2) not null default 0 check (total_fat_g >= 0),
  was_edited boolean not null default false,
  client_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);

-- 9. Các dòng món trong bữa ăn
create table public.meal_log_items (
  id uuid primary key default gen_random_uuid(),
  meal_log_id uuid not null references public.meal_logs(id) on delete cascade,
  food_id uuid references public.foods(id) on delete set null,
  pot_id uuid references public.pots(id) on delete set null,
  display_name text not null,
  state text not null default 'cooked' check (state in ('raw','cooked','na')),
  grams numeric(8,2) check (grams > 0),
  portion_fraction numeric(5,4) check (portion_fraction > 0),
  kcal numeric(8,2) not null check (kcal >= 0),
  protein_g numeric(7,2) not null check (protein_g >= 0),
  carb_g numeric(7,2) not null check (carb_g >= 0),
  fat_g numeric(7,2) not null check (fat_g >= 0),
  source text not null check (source in ('vn_fct','usda','label','ai_estimate','user')),
  confidence numeric(3,2) not null default 1.00 check (confidence between 0 and 1),
  flags text[] not null default '{}'::text[]
);

-- 10. Hàng đợi món thiếu (chiến lược cuốn chiếu DB)
create table public.missing_food_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  raw_name text not null,
  raw_norm text generated always as (public.vn_norm(raw_name)) stored,
  context text,
  ai_estimate jsonb,
  status text not null default 'pending' check (status in ('pending','resolved','ignored')),
  resolved_food_id uuid references public.foods(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 11. Nhật ký gọi AI (bắt buộc cho mọi lời gọi)
create table public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  endpoint text not null,
  input_kind text not null,
  provider text not null,
  model text not null,
  escalated boolean not null default false,
  prompt_tokens int,
  output_tokens int,
  latency_llm_ms int,
  latency_embed_ms int,
  latency_match_ms int,
  latency_total_ms int not null,
  success boolean not null,
  error_code text,
  created_at timestamptz not null default now()
);

-- 12. Idempotency cho Edge Function /parse
create table public.idempotency_keys (
  user_id uuid not null references auth.users(id) on delete cascade,
  key uuid not null,
  endpoint text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- 13. Mẫu eval thu thập từ nút "Đưa vào bộ eval"
create table public.eval_samples (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sample_kind text not null check (sample_kind in ('text','audio','image_label','image_receipt')),
  storage_path text,
  input_text text,
  raw_ai_output jsonb,
  expected jsonb not null,
  notes text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Hybrid Search indexes (dùng tường minh operator class trong schema extensions)
create index idx_foods_name_trgm
  on public.foods using gin (name_norm extensions.gin_trgm_ops);

create index idx_food_aliases_trgm
  on public.food_aliases using gin (alias_norm extensions.gin_trgm_ops);

create index idx_foods_embedding_hnsw
  on public.foods using hnsw (embedding extensions.vector_cosine_ops);

-- Truy vấn thường xuyên theo user & thời gian
create index idx_foods_owner on public.foods (owner_id);
create index idx_food_aliases_food on public.food_aliases (food_id);
create index idx_portion_units_food on public.portion_units (food_id);
create index idx_pantry_user_active
  on public.pantry_items (user_id, archived) where archived = false;
create index idx_pots_user_active
  on public.pots (user_id, status) where status = 'active';
create index idx_pot_ingredients_pot on public.pot_ingredients (pot_id);
create index idx_meal_logs_user_eaten on public.meal_logs (user_id, eaten_at desc);
create index idx_meal_log_items_log on public.meal_log_items (meal_log_id);
create index idx_missing_food_queue_user_status
  on public.missing_food_queue (user_id, status);
create index idx_ai_calls_user_created on public.ai_calls (user_id, created_at desc);
create index idx_idempotency_created on public.idempotency_keys (created_at);
create index idx_eval_samples_user_created on public.eval_samples (user_id, created_at desc);

-- ============================================================================
-- ROW LEVEL SECURITY (BẮT BUỘC TRÊN CẢ 13 BẢNG)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.foods enable row level security;
alter table public.food_aliases enable row level security;
alter table public.portion_units enable row level security;
alter table public.pantry_items enable row level security;
alter table public.pots enable row level security;
alter table public.pot_ingredients enable row level security;
alter table public.meal_logs enable row level security;
alter table public.meal_log_items enable row level security;
alter table public.missing_food_queue enable row level security;
alter table public.ai_calls enable row level security;
alter table public.idempotency_keys enable row level security;
alter table public.eval_samples enable row level security;

-- Bảng thuộc về 1 người dùng
create policy "profiles_own" on public.profiles
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "pantry_items_own" on public.pantry_items
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "pots_own" on public.pots
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "meal_logs_own" on public.meal_logs
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "missing_food_queue_own" on public.missing_food_queue
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "ai_calls_own" on public.ai_calls
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "idempotency_keys_own" on public.idempotency_keys
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "eval_samples_own" on public.eval_samples
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Bảng con kiểm tra quyền sở hữu qua bảng cha
create policy "pot_ingredients_own" on public.pot_ingredients
  for all to authenticated
  using (
    exists (
      select 1 from public.pots p
      where p.id = pot_id and p.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.pots p
      where p.id = pot_id and p.user_id = auth.uid()
    )
  );

create policy "meal_log_items_own" on public.meal_log_items
  for all to authenticated
  using (
    exists (
      select 1 from public.meal_logs m
      where m.id = meal_log_id and m.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.meal_logs m
      where m.id = meal_log_id and m.user_id = auth.uid()
    )
  );

-- Bảng dùng chung (owner_id IS NULL) + riêng của user (owner_id = auth.uid())
create policy "foods_select_shared_or_own" on public.foods
  for select to authenticated
  using (owner_id is null or owner_id = auth.uid());

create policy "foods_insert_own" on public.foods
  for insert to authenticated
  with check (owner_id = auth.uid());

create policy "foods_update_own" on public.foods
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "foods_delete_own" on public.foods
  for delete to authenticated
  using (owner_id = auth.uid());

create policy "food_aliases_select_shared_or_own" on public.food_aliases
  for select to authenticated
  using (owner_id is null or owner_id = auth.uid());

create policy "food_aliases_insert_own" on public.food_aliases
  for insert to authenticated
  with check (owner_id = auth.uid());

create policy "food_aliases_update_own" on public.food_aliases
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "food_aliases_delete_own" on public.food_aliases
  for delete to authenticated
  using (owner_id = auth.uid());

create policy "portion_units_select_shared_or_own" on public.portion_units
  for select to authenticated
  using (owner_id is null or owner_id = auth.uid());

create policy "portion_units_insert_own" on public.portion_units
  for insert to authenticated
  with check (owner_id = auth.uid());

create policy "portion_units_update_own" on public.portion_units
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "portion_units_delete_own" on public.portion_units
  for delete to authenticated
  using (owner_id = auth.uid());

-- ============================================================================
-- STORAGE BUCKET PRIVATE: eval-media (chỉ lưu khi người dùng bấm "Đưa vào eval")
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('eval-media', 'eval-media', false)
on conflict (id) do nothing;

create policy "eval_media_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'eval-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "eval_media_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'eval-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "eval_media_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'eval-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'eval-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "eval_media_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'eval-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
