# LẠNG — Kiến trúc kỹ thuật (ARCHITECTURE)

> Phiên bản tài liệu: 1.0 (25/11/2026) · Tài liệu liên quan: [PRD.md](PRD.md), [ROADMAP.md](ROADMAP.md), [AGENTS.md](../AGENTS.md)

## 1. Tổng quan hệ thống & cấu trúc repo

### 1.1 Sơ đồ kiến trúc tổng thể

```mermaid
flowchart LR
    APP["Expo Android App (S23 FE) - Micro, Camera, Notifications, SQLite Outbox"] -->|"JWT + Idempotency-Key (audio/image/text)"| PARSE["Supabase Edge Function /parse (Deno TS)"]
    APP -->|"JWT + client_id (RPC atomic)"| DB[("Supabase Postgres - pg_trgm + pgvector + RLS")]
    WEB["Next.js Web (v1.5) - Dashboard, Noi, Tu do"] --> DB
    PARSE -->|"1 multimodal call + batch embed"| LLM["LlmProvider Abstraction - Gemini Flash-Lite / Flash"]
    PARSE -->|"match_foods() + log ai_calls"| DB
    APP -.->|"Chi khi bam Dua vao eval"| ST["Supabase Storage - private bucket eval-media"]
    PY["tools/ Python - Ingest VN FCT + USDA, Embed, Eval Runner"] -->|"Service Role"| DB
    PY -->|"JWT test user"| PARSE
```

### 1.2 Cấu trúc repo trên Windows (K1 — sao chép, không dùng symlink)

Để tránh hoàn toàn xung đột giữa **Metro bundler (Expo)** và **Deno (Supabase Edge Functions)** trên Windows, repo **không dùng npm/pnpm workspace hay symlink**:

```
LANG/
├─ package.json                     # chỉ chứa scripts root: sync, sync:check
├─ AGENTS.md                        # luật làm việc cho mọi phiên agent
├─ docs/
│  ├─ PRD.md
│  ├─ ARCHITECTURE.md
│  └─ ROADMAP.md
├─ packages/
│  └─ shared/
│     └─ src/                       # NGUỒN GỐC DUY NHẤT (pure TS + zod)
│        ├─ schemas/
│        │  ├─ parse.ts             # ParseRequest, ParseResponse, LabelReading, Candidate
│        │  ├─ domain.ts            # Food, Pot, PantryItem, MealLog, Profile
│        │  └─ rpc.ts               # Payload cho commit_* RPCs
│        ├─ nutrition.ts            # tính kcal/macro, edible_ratio, cooked_yield_factor, Mifflin-St Jeor
│        ├─ units.ts                # từ điển đơn vị Việt (lạng, cân, bát/chén, thìa...)
│        └─ index.ts
├─ scripts/
│  └─ sync-shared.mjs               # Node thuần, sao chép shared -> các đích + kiểm tra --check
├─ apps/
│  ├─ mobile/                       # Expo (React Native + TS, npm riêng)
│  │  ├─ app.json
│  │  ├─ eas.json
│  │  └─ src/
│  │     ├─ shared/                 # [GENERATED] bản sao từ packages/shared/src
│  │     ├─ lib/                    # supabase.ts, auth.ts, outbox.ts, media.ts, notifications.ts
│  │     ├─ components/             # ConfirmationCard, CaptureButton, DaySummary...
│  │     └─ screens/
│  └─ web/                          # (v1.5) Next.js — thêm vào danh sách đích của sync-shared.mjs
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/                   # SQL migrations (đánh số tăng dần theo timestamp)
│  └─ functions/
│     ├─ deno.json                  # import map: { "imports": { "zod": "npm:zod@3" } }
│     ├─ _shared/
│     │  ├─ contracts/              # [GENERATED] bản sao từ packages/shared/src
│     │  ├─ supabase.ts             # tạo Supabase client từ JWT của request
│     │  ├─ rate_limit.ts           # giới hạn quota/ngày theo user
│     │  └─ llm/
│     │     ├─ provider.ts          # interface LlmProvider
│     │     ├─ gemini.ts            # GeminiProvider (REST fetch, không phụ thuộc SDK)
│     │     ├─ prompts.ts           # ghép prompt động + context Tủ đồ/Nồi/đơn vị
│     │     └─ index.ts             # factory đọc từ biến môi trường
│     ├─ parse/index.ts             # POST /functions/v1/parse
│     └─ match/index.ts             # POST /functions/v1/match (nội bộ & eval)
└─ tools/                           # Python venv + requirements.txt
   ├─ ingest/
   │  ├─ parse_vn_fct.py            # hỗ trợ trích xuất PDF Viện Dinh dưỡng -> CSV để người duyệt
   │  ├─ fetch_usda.py              # lấy thực phẩm & yield factor từ USDA API
   │  ├─ seed_db.py                 # nạp foods + food_aliases + portion_units lên Supabase
   │  └─ embed_foods.py             # sinh vector 768 chiều cho foods chưa có embedding
   └─ eval/
      ├─ datasets/                  # match_v1.jsonl, parse_text_v1.jsonl, parse_audio_v1.jsonl, ...
      ├─ run.py                     # runner hỗ trợ --suite match|parse --modes trgm_only,hybrid
      └─ reports/                   # YYYY-MM-DD.md (tư liệu CV)
```

#### Quy tắc của `scripts/sync-shared.mjs`
- Sao chép toàn bộ `packages/shared/src/**/*.ts` sang 2 đích (v1):
  1. `apps/mobile/src/shared/`
  2. `supabase/functions/_shared/contracts/`
  *(Ở v1.5 chỉ cần thêm `apps/web/src/shared/` vào mảng `TARGETS`.)*
- Thêm header trên dòng đầu của mọi file đích:
  `// GENERATED FROM packages/shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync`
- Xóa các file mồ côi ở đích nếu file gốc đã bị xóa.
- **Quy ước import & phương án dự phòng cho Metro:**
  - Trong `packages/shared/src`, mọi import tương đối **bắt buộc viết rõ đuôi `.ts`** (ví dụ `import { ... } from './units.ts'`) vì Deno yêu cầu.
  - Khi sao chép sang `supabase/functions/_shared/contracts/`, giữ nguyên đuôi `.ts`.
  - Khi sao chép sang `apps/mobile/src/shared/`: ưu tiên giữ nguyên nếu Expo Metro + `tsconfig.json` (`allowImportingTsExtensions: true`) chạy ổn; **nếu Metro gặp lỗi phân giải đuôi `.ts`**, `sync-shared.mjs` bật chế độ tự động **bỏ đuôi `.ts`** trên các câu lệnh `import/export` tương đối khi ghi vào đích `apps/mobile/src/shared/` (regex chỉ khớp `from './...ts'` / `from '../...ts'`).
  - Lệnh `npm run sync:check` (`node scripts/sync-shared.mjs --check`) so sánh nội dung thực tế tại từng đích với nội dung đã biến đổi tương ứng của đích đó; thoát với mã lỗi khác 0 nếu có bất kỳ sai lệch hoặc file thừa nào.

---

## 2. Lược đồ cơ sở dữ liệu (Postgres + Supabase)

### 2.1 Extensions & hàm chuẩn hóa tiếng Việt

```sql
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists vector with schema extensions;

-- Chuẩn hóa chữ tiếng Việt: bỏ dấu + đưa về thường + xử lý chắc chắn chữ đ/Đ
-- Cần IMMUTABLE để dùng được trong generated column và expression index.
-- Trên Supabase cloud, extensions cài trong schema `extensions`.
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
      replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, t)), 'đ', 'd'),
      '\s+', ' ', 'g'
    )
  );
$$;
```

> [!NOTE]
> `unaccent` trong Postgres đôi khi bỏ sót chữ `đ/Đ` tùy bản phân phối dictionary. Việc bọc `replace(..., 'đ', 'd')` sau `lower(unaccent(...))` đảm bảo các món như *đùi gà, đậu phụ, đường* luôn chuẩn hóa thành `dui ga, dau phu, duong`.

### 2.2 Các bảng lõi

Mọi bảng ghi từ app đều mang `client_id uuid` với ràng buộc `unique (user_id, client_id)` để đảm bảo idempotency ở tầng DB.

```sql
-- 1. Hồ sơ & mục tiêu người dùng
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  sex text check (sex in ('male', 'female')),
  birth_year int check (birth_year between 1930 and 2020),
  height_cm numeric(5,1),
  weight_kg numeric(5,2),
  activity_level text check (activity_level in ('sedentary','light','moderate','active','very_active')),
  goal_direction text not null default 'gain' check (goal_direction in ('gain','maintain','lose')),
  -- Mục tiêu hiện hành (tự tính bằng Mifflin-St Jeor hoặc ghi đè thủ công)
  target_kcal int not null default 2500,
  target_protein_g int not null default 140,
  target_carb_g int not null default 320,
  target_fat_g int not null default 70,
  target_overridden boolean not null default false,
  -- Khẩu phần quen & thói quen nấu ăn
  portion_prefs jsonb not null default '{"bat_com_g": 180}'::jsonb,
  default_oil_g numeric(5,1) not null default 10.0,
  reminder_times text[] not null default array['07:30','12:00','18:30'],
  tz text not null default 'Asia/Ho_Chi_Minh',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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
  fiber_per_100g numeric(6,2) not null default 0,
  -- Quy đổi thực tế
  edible_ratio numeric(4,3) not null default 1.000 check (edible_ratio > 0 and edible_ratio <= 1),
  cooked_yield_factor numeric(4,3) check (cooked_yield_factor > 0), -- khối lượng chín / khối lượng sống
  raw_food_id uuid references public.foods(id) on delete set null,
  -- Đồ đóng gói / nhãn (ảnh ①)
  brand text,
  serving_size_g numeric(7,2),
  serving_label text, -- ví dụ "1 muỗng (30g)"
  -- Nguồn gốc & độ tin cậy (bắt buộc theo nguyên tắc #5)
  source text not null check (source in ('vn_fct','usda','label','ai_estimate','user')),
  source_ref text,    -- mã VN FCT hoặc USDA FDC ID
  confidence numeric(3,2) not null default 1.00 check (confidence between 0 and 1),
  verified boolean not null default false,
  -- Embedding đa ngôn ngữ (sinh bằng tools/ingest/embed_foods.py, cùng model với runtime)
  embedding vector(768),
  client_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, client_id)
);

-- 3. Tên đồng nghĩa, từ địa phương, viết tắt hóa đơn (BHX, Maxidi)
create table public.food_aliases (
  id uuid primary key default gen_random_uuid(),
  food_id uuid not null references public.foods(id) on delete cascade,
  owner_id uuid references auth.users(id) on delete cascade, -- NULL = chung; UUID = học riêng từ user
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
  food_id uuid references public.foods(id) on delete cascade, -- NULL = áp dụng chung cho đơn vị đó
  unit_name text not null,
  unit_norm text generated always as (public.vn_norm(unit_name)) stored,
  grams numeric(7,2) not null check (grams > 0)
);

-- 5. Tủ đồ (nguyên liệu lẻ đã mua — v1 chưa trừ tồn kho)
create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  food_id uuid not null references public.foods(id) on delete restrict,
  raw_label text,     -- tên gốc in trên hóa đơn/tem
  purchased_grams numeric(8,2),
  store text check (store in ('bhx','maxidi','market','other')),
  purchased_at timestamptz not null default now(),
  archived boolean not null default false,
  client_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);

-- 6. Nồi (mẻ nấu từ nguyên liệu sống)
create table public.pots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  cooking_method text check (cooking_method in ('kho','xao','chien','luoc','canh','nuong','other')),
  total_raw_grams numeric(8,2) not null default 0,
  total_cooked_grams numeric(8,2), -- tùy chọn nếu người dùng có cân sau khi nấu
  planned_servings numeric(5,2),   -- ví dụ chia 4 hộp
  consumed_fraction numeric(5,4) not null default 0 check (consumed_fraction >= 0),
  -- Tổng dinh dưỡng cả nồi (tính tất định từ pot_ingredients)
  total_kcal numeric(8,2) not null,
  total_protein_g numeric(7,2) not null,
  total_carb_g numeric(7,2) not null,
  total_fat_g numeric(7,2) not null,
  status text not null default 'active' check (status in ('active','finished')),
  cooked_at timestamptz not null default now(),
  client_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);

create table public.pot_ingredients (
  id uuid primary key default gen_random_uuid(),
  pot_id uuid not null references public.pots(id) on delete cascade,
  food_id uuid references public.foods(id) on delete set null,
  display_name text not null,
  raw_grams numeric(8,2) not null check (raw_grams > 0),
  edible_grams numeric(8,2) not null check (edible_grams > 0),
  kcal numeric(8,2) not null,
  protein_g numeric(7,2) not null,
  carb_g numeric(7,2) not null,
  fat_g numeric(7,2) not null,
  is_oil_suggestion boolean not null default false,
  source text not null,
  confidence numeric(3,2) not null default 1.00
);

-- 7. Nhật ký bữa ăn (lưu bản chụp macro tại thời điểm ghi)
create table public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  eaten_at timestamptz not null default now(),
  meal_slot text check (meal_slot in ('breakfast','lunch','dinner','snack')),
  input_kind text not null check (input_kind in ('text','audio','image','quick_repeat','pot')),
  transcript text,
  total_kcal numeric(8,2) not null default 0,
  total_protein_g numeric(7,2) not null default 0,
  total_carb_g numeric(7,2) not null default 0,
  total_fat_g numeric(7,2) not null default 0,
  was_edited boolean not null default false, -- đo chỉ số North Star "tỷ lệ xác nhận không phải sửa"
  client_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);

create table public.meal_log_items (
  id uuid primary key default gen_random_uuid(),
  meal_log_id uuid not null references public.meal_logs(id) on delete cascade,
  food_id uuid references public.foods(id) on delete set null,
  pot_id uuid references public.pots(id) on delete set null,
  display_name text not null,
  state text not null default 'cooked' check (state in ('raw','cooked','na')),
  grams numeric(8,2),
  portion_fraction numeric(5,4), -- dùng khi ăn từ Nồi (ví dụ 0.3333)
  kcal numeric(8,2) not null,
  protein_g numeric(7,2) not null,
  carb_g numeric(7,2) not null,
  fat_g numeric(7,2) not null,
  source text not null,
  confidence numeric(3,2) not null default 1.00,
  flags text[] not null default '{}'::text[] -- ví dụ: ai_estimate, label_read, low_confidence
);

-- 8. Hàng đợi món thiếu (nuôi chiến lược cuốn chiếu DB)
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

-- 9. Nhật ký gọi AI (bắt buộc cho mọi lời gọi; tư liệu độ trễ & chi phí cho CV)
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

-- 10. Idempotency cho Edge Function /parse
create table public.idempotency_keys (
  user_id uuid not null references auth.users(id) on delete cascade,
  key uuid not null,
  endpoint text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- 11. Mẫu eval thu thập từ nút "Đưa vào bộ eval"
create table public.eval_samples (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sample_kind text not null check (sample_kind in ('text','audio','image_label','image_receipt')),
  storage_path text, -- đường dẫn trong private bucket eval-media (nếu có file gốc)
  input_text text,
  raw_ai_output jsonb,
  expected jsonb not null, -- kết quả người dùng đã sửa/xác nhận
  notes text,
  created_at timestamptz not null default now()
);
```

### 2.3 Indexes

```sql
-- Hybrid Search indexes
create index idx_foods_name_trgm on public.foods using gin (name_norm gin_trgm_ops);
create index idx_food_aliases_trgm on public.food_aliases using gin (alias_norm gin_trgm_ops);
create index idx_foods_embedding_hnsw on public.foods using hnsw (embedding vector_cosine_ops);

-- Truy vấn thường xuyên theo user & thời gian
create index idx_foods_owner on public.foods (owner_id);
create index idx_food_aliases_food on public.food_aliases (food_id);
create index idx_pantry_user_active on public.pantry_items (user_id, archived) where archived = false;
create index idx_pots_user_active on public.pots (user_id, status) where status = 'active';
create index idx_meal_logs_user_eaten on public.meal_logs (user_id, eaten_at desc);
create index idx_ai_calls_user_created on public.ai_calls (user_id, created_at desc);
create index idx_idempotency_created on public.idempotency_keys (created_at);
```

### 2.4 Row Level Security (RLS) & Storage

**Bắt buộc bật RLS trên tất cả 13 bảng.** Quy ước policy:
- **Bảng thuộc về 1 người dùng** (`profiles`, `pantry_items`, `pots`, `meal_logs`, `missing_food_queue`, `ai_calls`, `idempotency_keys`, `eval_samples`):
  `using (user_id = auth.uid()) with check (user_id = auth.uid())`.
- **Bảng con** (`pot_ingredients`, `meal_log_items`): kiểm tra quyền sở hữu qua bảng cha (`exists (select 1 from pots p where p.id = pot_id and p.user_id = auth.uid())`, tương tự cho `meal_logs`).
- **Bảng dùng chung + riêng** (`foods`, `food_aliases`, `portion_units`):
  - `SELECT`: `owner_id is null or owner_id = auth.uid()`
  - `INSERT / UPDATE / DELETE`: `owner_id = auth.uid()` (dữ liệu chung `owner_id is null` chỉ ghi bằng service role từ `tools/ingest/seed_db.py`).
- **Storage bucket `eval-media`**: tạo ở chế độ **Private**. Policy chỉ cho phép user đọc/ghi trong thư mục prefix `${auth.uid()}/...`.

---

## 3. Hybrid Search (`pg_trgm` + `pgvector` + RRF — K3)

### 3.1 Nguyên tắc thiết kế
1. **Không sót tên chính:** nhánh `pg_trgm` tìm trên **cả `foods.name_norm` và `food_aliases.alias_norm`** (đều có index `gin_trgm_ops`). Đồng thời, khi `seed_db.py` nạp món mới có thể kèm alias `kind = 'canonical'`, còn khi user tạo món riêng (`commit_custom_food`) thì không cần tạo alias thủ công vẫn khớp được ngay.
2. **Bảo vệ phạm vi chủ sở hữu trong mọi nhánh:** cả nhánh `trgm` lẫn nhánh `vec` đều lọc rõ `(f.owner_id is null or f.owner_id = auth.uid())`.
3. **Ưu tiên ngữ cảnh người dùng:** thực phẩm đang nằm trong **Tủ đồ** (`pantry_items` chưa `archived`) hoặc là **món riêng** (`owner_id = auth.uid()`) được cộng điểm thưởng RRF nhẹ để nổi lên đầu.
4. **Cùng model embedding:** `tools/ingest/embed_foods.py` và Edge Function `/parse` bắt buộc dùng cùng `EMBED_MODEL` và `EMBED_DIM = 768`. Văn bản đem đi embed cho mỗi thực phẩm có dạng: `"<name_vi> (<state>). Tên gọi khác: <aliases nối bằng dấu phẩy>"`.

### 3.2 Hàm SQL `match_foods`

```sql
create or replace function public.match_foods(
  q text,
  q_emb extensions.vector(768) default null,
  p_state text default null,       -- 'raw' | 'cooked' | null
  p_mode text default 'hybrid',    -- 'hybrid' | 'trgm_only' (dùng cho eval)
  p_k int default 5
)
returns table (
  food_id uuid,
  name_vi text,
  state text,
  source text,
  confidence numeric,
  in_pantry boolean,
  is_custom boolean,
  score double precision,
  trgm_sim real,
  vec_dist double precision
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
with
params as (
  select public.vn_norm(q) as qn, auth.uid() as uid
),
trgm_raw as (
  -- Nhánh 1a: tên chính trên foods.name_norm
  select f.id as food_id, similarity(f.name_norm, p.qn) as sim
  from public.foods f, params p
  where (f.owner_id is null or f.owner_id = p.uid)
    and f.name_norm % p.qn
  union all
  -- Nhánh 1b: tên đồng nghĩa / địa phương / viết tắt hóa đơn trên food_aliases.alias_norm
  select a.food_id, similarity(a.alias_norm, p.qn) as sim
  from public.food_aliases a
  join public.foods f on f.id = a.food_id
  cross join params p
  where (f.owner_id is null or f.owner_id = p.uid)
    and (a.owner_id is null or a.owner_id = p.uid)
    and a.alias_norm % p.qn
),
trgm_ranked as (
  select
    food_id,
    max(sim) as trgm_sim,
    row_number() over (order by max(sim) desc) as r_trgm
  from trgm_raw
  group by food_id
  limit 20
),
vec_ranked as (
  select
    f.id as food_id,
    (f.embedding <=> q_emb) as vec_dist,
    row_number() over (order by f.embedding <=> q_emb asc) as r_vec
  from public.foods f, params p
  where p_mode = 'hybrid'
    and q_emb is not null
    and f.embedding is not null
    and (f.owner_id is null or f.owner_id = p.uid)
  order by f.embedding <=> q_emb asc
  limit 20
),
combined as (
  select
    coalesce(t.food_id, v.food_id) as food_id,
    coalesce(t.trgm_sim, 0::real) as trgm_sim,
    v.vec_dist,
    coalesce(1.0 / (60.0 + t.r_trgm), 0.0)
      + coalesce(1.0 / (60.0 + v.r_vec), 0.0) as rrf_score
  from trgm_ranked t
  full outer join vec_ranked v on t.food_id = v.food_id
),
user_pantry as (
  select distinct food_id
  from public.pantry_items, params p
  where user_id = p.uid and archived = false
)
select
  f.id as food_id,
  f.name_vi,
  f.state,
  f.source,
  f.confidence,
  (up.food_id is not null) as in_pantry,
  (f.owner_id is not null) as is_custom,
  (
    c.rrf_score
    + case when up.food_id is not null then 0.004 else 0.0 end
    + case when f.owner_id is not null then 0.002 else 0.0 end
    + case when p_state is not null and f.state = p_state then 0.003 else 0.0 end
  ) as score,
  c.trgm_sim,
  c.vec_dist
from combined c
join public.foods f on f.id = c.food_id
left join user_pantry up on up.food_id = f.id
order by score desc
limit p_k;
$$;
```

### 3.3 Ngưỡng khớp & kết nối dự phòng R2
- Gọi `s1` là điểm của ứng viên hạng nhất (hoặc kiểm tra kết hợp `trgm_sim` và `vec_dist`):
  - **Tự chọn (`score >= T1`):** chọn ngay ứng viên #1, vẫn trả `candidates[0..2]` để người dùng đổi bằng 1 chạm nếu muốn.
  - **Khớp mờ (`T2 <= score < T1`):** gắn cờ `low_confidence`, nổi bật danh sách top 3 ứng viên trên Thẻ xác nhận.
  - **Không khớp (`score < T2` hoặc không có ứng viên):**
    - Nếu là **món ghép** (ví dụ “bún bò”): kích hoạt dự phòng tầng 2 — gọi LLM phân rã thành nguyên liệu cơ bản rồi chạy `match_foods` lại cho từng nguyên liệu.
    - Nếu là **nguyên liệu đơn**: kích hoạt dự phòng tầng 3 — dùng ước tính của LLM, gắn cờ `ai_estimate` và ghi một bản ghi `pending` vào `missing_food_queue`.
- Giá trị ban đầu của `T1, T2` (và các trọng số boost `0.004 / 0.002 / 0.003`) sẽ được hiệu chỉnh bằng `tools/eval/run.py --suite match` ở M2.

---

## 4. Hợp đồng JSON & API

### 4.1 Edge Function `POST /functions/v1/parse`
- **Headers bắt buộc:**
  - `Authorization: Bearer <user_jwt>`
  - `Idempotency-Key: <uuid-v4>`
- **Giới hạn media:**
  - Audio: tối đa **30 giây**, định dạng `m4a/aac` ~16kHz (~200–400 KB).
  - Image: app nén trước khi gửi — cạnh dài tối đa **1024px**, JPEG chất lượng `0.7` (~150–350 KB).
  - Gửi bằng `media_b64` trong JSON body; **không lưu lên Storage** ở bước này.

```ts
// packages/shared/src/schemas/parse.ts (đặc tả rút gọn, bản thật định nghĩa bằng zod)
export type ParseInputKind = 'text' | 'audio' | 'image';
export type ParseHint = 'auto' | 'meal' | 'purchase' | 'cook' | 'label' | 'receipt';
export type ParseIntent = 'meal' | 'purchase' | 'cook' | 'eat_from_pot' | 'label';

export interface ParseRequest {
  input: {
    kind: ParseInputKind;
    text?: string;
    media_b64?: string;
    mime?: string; // 'audio/mp4' | 'audio/m4a' | 'image/jpeg'
  };
  hint?: ParseHint;
  client_time: string; // ISO 8601
  tz: string;          // 'Asia/Ho_Chi_Minh'
  match_mode?: 'hybrid' | 'trgm_only'; // chỉ dùng cho eval, mặc định 'hybrid'
}

export interface FoodCandidate {
  food_id: string;
  name_vi: string;
  state: 'raw' | 'cooked' | 'na';
  source: 'vn_fct' | 'usda' | 'label' | 'ai_estimate' | 'user';
  score: number;
  in_pantry: boolean;
  is_custom: boolean;
  per_100g: { kcal: number; protein_g: number; carb_g: number; fat_g: number; edible_ratio: number };
}

export interface ParsedItem {
  raw_name: string;
  qty?: number;
  unit?: string;
  grams: number;
  state: 'raw' | 'cooked' | 'na';
  confidence: number; // 0..1
  match: {
    food_id?: string;
    pot_id?: string;
    candidates: FoodCandidate[];
  };
  nutrition: { kcal: number; protein_g: number; carb_g: number; fat_g: number };
  flags: Array<'ai_estimate' | 'label_read' | 'low_confidence' | 'oil_suggestion' | 'decomposed'>;
}

export interface LabelReading {
  product_name: string;
  brand?: string;
  basis: 'per_100g' | 'per_serving';
  serving_size_g?: number;
  serving_label?: string;
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
  confidence: number;
}

export interface ParseResponse {
  request_id: string;
  transcript?: string;
  intent: ParseIntent;
  items: ParsedItem[];
  label?: LabelReading;
  pot_ref?: { pot_id: string; pot_name: string; fraction?: number; cooked_grams?: number };
  store_detected?: 'bhx' | 'maxidi' | 'other';
  questions?: string[]; // tối đa 1 phần tử
  meta: {
    model: string;
    escalated: boolean;
    latency_ms: { llm: number; embed: number; match: number; total: number };
  };
}
```

#### Luồng xử lý bên trong `/parse`
1. Xác thực JWT người dùng; kiểm tra `Idempotency-Key` trong `idempotency_keys` → nếu đã tồn tại, trả ngay `response` cũ.
2. Kiểm tra rate limit trong ngày (nếu bật giới hạn quota).
3. Nạp ngữ cảnh nhẹ của người dùng: `profiles` (khẩu phần quen, mức dầu quen), danh sách tối đa 30 tên trong `pantry_items` (chưa archived) và tối đa 10 `pots` đang `active`.
4. Kiểm tra cache text (R4): **chỉ áp dụng khi `input.kind === 'text'`** và câu nhập khớp chính xác mẫu đã chuẩn hóa gần đây (không bao giờ cache file âm thanh).
5. Gọi `llm.parse(input, ctx)` để nhận bản nháp JSON (`ParseDraft`) có ép schema.
   - Nếu rơi vào điều kiện nâng cấp (`hint === 'receipt'`, JSON lỗi schema, hoặc `avg_confidence < 0.65`): gọi lại **tối đa 1 lần** bằng `LLM_MODEL_HARD`.
6. Nếu `intent === 'label'` (ảnh ①): trả trực tiếp `label` đọc được từ nhãn (đánh cờ `label_read`), không cần gọi `match_foods`.
7. Với các intent khác:
   - Gọi `llm.embed(uniqueItemNames)` theo **1 lô duy nhất** (bỏ qua nếu `match_mode === 'trgm_only'`).
   - Gọi `match_foods()` song song cho từng món.
   - Chạy tính toán dinh dưỡng tất định từ `packages/shared/src/nutrition.ts` (áp `edible_ratio`, hệ số chín nếu cần).
   - Nếu `intent === 'cook'` và chưa có món dầu/mỡ nào trong danh sách: tự động chèn 1 dòng `Dầu ăn` với lượng gợi ý theo kiểu nấu (`kho/xào/chiên`) hoặc `profiles.default_oil_g`, gắn cờ `oil_suggestion`.
   - Nếu món chưa có trong DB (tầng 3 R2): giữ ước tính của LLM với cờ `ai_estimate` và ghi `missing_food_queue`.
8. Ghi 1 dòng vào `ai_calls` và lưu kết quả vào `idempotency_keys`, trả `ParseResponse`.

### 4.2 Edge Function `POST /functions/v1/match` (nội bộ / eval)
Nhận `{ queries: string[], mode: 'hybrid' | 'trgm_only', k?: number }`, chạy `llm.embed` (khi `hybrid`) + `match_foods` và trả danh sách ứng viên kèm độ trễ. Dùng trực tiếp cho `tools/eval/run.py --suite match` để so sánh công bằng hai chế độ trên cùng mã nguồn production.

### 4.3 Ghi dữ liệu qua Postgres RPC (không đi qua Edge Function)
Tất cả RPC dùng `security invoker` (RLS vẫn bảo vệ hoàn toàn), chạy trong 1 transaction và chống trùng bằng `p_client_id`:
- `commit_meal(p_client_id, p_eaten_at, p_meal_slot, p_input_kind, p_transcript, p_was_edited, p_items jsonb)` — ghi `meal_logs` + `meal_log_items`; nếu có dòng `pot_id` thì cộng dồn `pots.consumed_fraction`.
- `commit_pot(p_client_id, p_name, p_cooking_method, p_total_cooked_grams, p_planned_servings, p_ingredients jsonb)` — ghi `pots` + `pot_ingredients`; nếu user sửa lượng dầu gợi ý thì cập nhật `profiles.default_oil_g`.
- `commit_pantry(p_store, p_items jsonb)` — ghi nhiều dòng vào `pantry_items` (mỗi phần tử trong `p_items` mang một `client_id` UUID riêng để không đụng `unique (user_id, client_id)` khi ghi nhiều món từ cùng 1 hóa đơn); nếu user sửa tên viết tắt hóa đơn sang một `food_id`, tự động thêm 1 dòng `food_aliases (kind='receipt_abbrev', store=p_store, owner_id=auth.uid())` để lần sau nhận đúng ngay.
- `commit_custom_food(p_client_id, p_food jsonb)` — tạo thực phẩm riêng trong `foods` (`owner_id = auth.uid()`), dùng cho ảnh ① nhãn và món ghép đã phân rã.

### 4.4 Chính sách cache (R4)
- **Được cache:** kết quả parse của câu nhập **chữ** giống hệt nhau (TTL ngắn trong app/server), danh sách món gần đây & món riêng (local SQLite/AsyncStorage để ăn lại 1 chạm không gọi AI), bảng ánh xạ `food_aliases` (bao gồm viết tắt hóa đơn).
- **Không cache:** file âm thanh (mỗi lần nói là sóng âm khác nhau và gửi thẳng vào LLM theo R3).

---

## 5. Lớp trừu tượng LLM (`supabase/functions/_shared/llm/`)

```ts
export interface LlmParseResult {
  draft: LlmRawDraft; // đã validate bằng zod
  model: string;
  escalated: boolean;
  promptTokens?: number;
  outputTokens?: number;
  latencyMs: number;
}

export interface LlmProvider {
  parse(input: ParseRequest['input'], ctx: PromptContext): Promise<LlmParseResult>;
  embed(texts: string[]): Promise<{ vectors: number[][]; latencyMs: number }>;
}
```

- **`GeminiProvider`** gọi trực tiếp Gemini REST API qua `fetch` chuẩn của Deno (không cài SDK nặng để giữ cold-start Edge Function thấp):
  - `parse`: gửi `contents` (text + `inline_data` base64 cho audio/image) cùng `generationConfig.responseMimeType = "application/json"` và `responseSchema` tương ứng.
  - `embed`: gọi endpoint `batchEmbedContents` với `outputDimensionality: Number(Deno.env.get('EMBED_DIM') ?? 768)`.
- **Biến môi trường bắt buộc (không hard-code trong code):**
  - `LLM_PROVIDER=gemini`
  - `LLM_MODEL_DEFAULT` (ví dụ dòng Gemini Flash-Lite hiện hành — kiểm tra lại tên chính xác trong Google AI Studio ở M1)
  - `LLM_MODEL_HARD` (ví dụ dòng Gemini Flash hiện hành)
  - `EMBED_MODEL` (model embedding đa ngôn ngữ Gemini, khớp tuyệt đối với `tools/.env`)
  - `EMBED_DIM=768`
  - `GEMINI_API_KEY` (lưu trong Supabase Secrets, tuyệt đối không xuất hiện ở `apps/mobile`)
- **Luật nâng cấp model (`escalated = true`):**
  1. `hint === 'receipt'` (hóa đơn nhiều dòng/mờ thường cần model mạnh hơn) → dùng thẳng `LLM_MODEL_HARD` hoặc nâng cấp nếu confidence thấp.
  2. Lần gọi bằng `LLM_MODEL_DEFAULT` trả về JSON không qua zod validation, hoặc confidence trung bình `< 0.65` → gọi lại **tối đa 1 lần** bằng `LLM_MODEL_HARD`.

---

## 6. Đăng nhập & bảo mật
- **App Android (v1):** dùng **Supabase OAuth với Google** qua `expo-web-browser` + deep link `lang://auth-callback` (luồng PKCE của `@supabase/supabase-js`). Không cần cấu hình SHA-1 cho native Google Sign-In.
- **Tài khoản demo (khi mở CV):** đăng nhập bằng email + mật khẩu (Supabase Auth) với dữ liệu mẫu nạp sẵn.
- **Session storage trên mobile:** `@react-native-async-storage/async-storage`.
- **Nguyên tắc phân quyền:** App và Edge Functions chỉ dùng `anon key` + JWT người dùng. Chỉ các script offline trong `tools/ingest/` được dùng `SUPABASE_SERVICE_ROLE_KEY`.

---

## 7. Idempotency & One-Way Outbox (K4 — Mốc 7)

> Chỉ đồng bộ **một chiều** (App → Server). Không đồng bộ hai chiều, không giải quyết xung đột phức tạp.

### 7.1 Bảng SQLite cục bộ trên app (`expo-sqlite`)
```sql
create table if not exists outbox (
  id text primary key,              -- UUID v4 = Idempotency-Key / client_id
  op_type text not null,            -- 'capture' | 'commit_meal' | 'commit_pot' | 'commit_pantry' | 'commit_custom_food'
  payload_json text not null,
  media_uri text,                   -- file âm thanh/ảnh tạm trong FileSystem.documentDirectory
  status text not null default 'pending', -- 'pending' | 'processing' | 'needs_review' | 'done' | 'failed'
  result_json text,                 -- ParseResponse lưu tạm khi status = 'needs_review'
  attempts int not null default 0,
  next_retry_at int not null default 0,
  last_error text,
  created_at int not null
);
```

### 7.2 Luồng hoạt động
```mermaid
stateDiagram-v2
    [*] --> pending: "Offline capture / quick repeat"
    pending --> processing: "NetInfo online & due"
    processing --> needs_review: "op_type = capture (goi /parse thanh cong)"
    processing --> done: "op_type = commit_* (RPC thanh cong)"
    processing --> pending: "Loi mang / 5xx (backoff mu)"
    processing --> failed: "Loi 4xx hoac qua 5 lan thu"
    needs_review --> done: "Nguoi dung mo The xac nhan & bam Luu"
```

- **Giữ vững nguyên tắc #1:** mục `capture` (ghi âm hoặc chụp ảnh lúc mất mạng) sau khi gửi `/parse` thành công **không tự lưu vào nhật ký**, mà chuyển sang `needs_review` và hiện badge/thông báo cục bộ *“Có N bữa chờ xác nhận”*. Khi người dùng xác nhận và lưu xong thì dọn file tạm `media_uri` và đánh dấu `done`.
- **Ăn lại 1 chạm lúc offline:** tạo ngay mục `commit_meal` kèm `id = client_id`; khi có mạng tự gọi `commit_meal(p_client_id = id, ...)`. Nhờ `unique (user_id, client_id)` ở Postgres, dù mạng chập chờn gửi lặp nhiều lần cũng **không bao giờ tạo bản ghi trùng**.
- **Kích hoạt gửi lại:** lắng nghe sự kiện đổi trạng thái mạng từ `@react-native-community/netinfo` và mỗi lần mở app (`AppState` chuyển sang `active`).

---

## 8. Nhắc giờ ăn cục bộ
- Dùng `expo-notifications` lên lịch lặp lại hằng ngày (`DailyTriggerInput`) theo mảng `profiles.reminder_times` (mặc định `07:30`, `12:00`, `18:30`).
- Hoàn toàn **cục bộ trên máy**, không cần push server hay Firebase Cloud Messaging.
- Khi người dùng chạm vào thông báo, mở thẳng màn hình nhập liệu chính.

---

## 9. Build, môi trường & vận hành trên Windows (không Docker)

### 9.1 Danh sách native modules cài ngay từ Mốc 1 (K2)
Để không phải build lại APK giữa chừng (gói EAS miễn phí khoảng 15 bản Android/tháng), cài đủ toàn bộ native modules của v1 ngay ở M1:

| Gói | Mục đích |
|---|---|
| `expo-dev-client` | Chạy Development Build trên S23 FE |
| `expo-audio` | Ghi âm nhấn giữ (M3) |
| `expo-camera` | Chụp nhãn ① và hóa đơn/tem ② (M5, M6) |
| `expo-image-manipulator` | Resize ảnh về 1024px + nén JPEG 0.7 (M5, M6) |
| `expo-notifications` | Nhắc giờ ăn cục bộ (M7) |
| `expo-sqlite` | Lưu outbox offline + cache món ăn lại 1 chạm (M2, M7) |
| `expo-file-system` | Đọc/ghi/xóa file âm thanh & ảnh tạm |
| `expo-web-browser` | Mở luồng Google OAuth |
| `expo-linking` | Nhận deep link `lang://auth-callback` |
| `expo-crypto` | Sinh UUID v4 cho `client_id` và `Idempotency-Key` |
| `@react-native-async-storage/async-storage` | Lưu phiên đăng nhập Supabase |
| `@react-native-community/netinfo` | Phát hiện online/offline để kích hoạt outbox (M7) |

### 9.2 Cấu hình EAS Build (`apps/mobile/eas.json`)
```json
{
  "cli": { "version": ">= 12.0.0" },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "android": { "buildType": "apk" }
    },
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" }
    }
  }
}
```
- Sau khi cài APK lên S23 FE, quá trình code hằng ngày chỉ cần chạy `npx expo start --dev-client` (thêm `--tunnel` nếu Wi-Fi/tường lửa Windows chặn kết nối LAN).

### 9.3 Quy trình Supabase trên cloud (không cần Docker)
- Tạo 1 project Supabase riêng cho môi trường phát triển (`lang-dev`).
- Liên kết bằng `npx supabase link --project-ref <ref>`.
- Đẩy migration: `npx supabase db push`.
- Đẩy Edge Functions: `npx supabase functions deploy parse --use-api` (cờ `--use-api` đóng gói trên cloud, không yêu cầu Docker Desktop trên Windows).
- Đặt secrets: `npx supabase secrets set GEMINI_API_KEY=... LLM_PROVIDER=gemini LLM_MODEL_DEFAULT=... LLM_MODEL_HARD=... EMBED_MODEL=... EMBED_DIM=768`.

### 9.4 Quản lý biến môi trường
| Nơi đặt | Biến | Ghi chú |
|---|---|---|
| `apps/mobile/.env` | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Chỉ chứa khóa công khai, không có key AI |
| Supabase Secrets | `GEMINI_API_KEY`, `LLM_PROVIDER`, `LLM_MODEL_DEFAULT`, `LLM_MODEL_HARD`, `EMBED_MODEL`, `EMBED_DIM` | Chạy trong Edge Functions |
| `tools/.env` (gitignored) | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `EVAL_USER_EMAIL`, `EVAL_USER_PASSWORD`, `GEMINI_API_KEY`, `EMBED_MODEL`, `EMBED_DIM`, `USDA_API_KEY` | Chạy script nạp DB và eval cục bộ |

---

## 10. Công cụ dữ liệu & hệ thống Eval (`tools/` Python)

### 10.1 Nạp dữ liệu dinh dưỡng cuốn chiếu
1. **Nguồn ưu tiên 1 — Bảng thành phần thực phẩm Việt Nam (Viện Dinh dưỡng):** `tools/ingest/parse_vn_fct.py` hỗ trợ đọc bảng PDF thành CSV nháp → chủ dự án duyệt và sửa tay → lưu thành `tools/data/foods_v1.csv` (khởi tạo 50–80 món ăn thật, bồi đắp dần tới 200–300 món).
2. **Nguồn ưu tiên 2 — USDA FoodData Central:** `tools/ingest/fetch_usda.py` bổ sung thực phẩm chưa có và `cooked_yield_factor`.
3. **Nạp & sinh embedding:** `seed_db.py` upsert `foods` + `food_aliases` + `portion_units`, sau đó `embed_foods.py` gọi `EMBED_MODEL` (768 chiều) cho các dòng có `embedding IS NULL`.

### 10.2 Bộ Eval (`tools/eval/`)
- **Suite `match` (`datasets/match_v1.jsonl`):** mỗi dòng gồm `{ "id", "query", "state", "expected_food_id", "tags": ["regional"|"receipt_abbrev"|"typo"] }`.
  - Chạy qua `/functions/v1/match` ở cả hai chế độ `--modes trgm_only,hybrid`.
  - Đo: **Top-1 Accuracy**, **Recall@3**, **MRR**, và độ trễ trung vị (p50/p95).
- **Suite `parse` (`datasets/parse_*.jsonl`):** tách riêng text, audio (file trong `eval-media` hoặc cục bộ), ảnh nhãn ①, ảnh tem/hóa đơn ②.
  - Chạy trực tiếp qua `/functions/v1/parse` bằng tài khoản test.
  - Đo: **Intent Accuracy**, **Item F1**, **Gram MAE (%)**, **State (Sống/Chín) Accuracy**, **p50/p95 Latency** (tách `llm / embed / match / total`), và **chi phí ước tính mỗi lần gọi**.
- **Đầu ra:** báo cáo markdown tự động lưu tại `tools/eval/reports/YYYY-MM-DD.md` có bảng so sánh `trgm_only` vs `hybrid` để đưa trực tiếp vào CV/Portfolio.
