-- LẠNG — M1 Hybrid Search RPC (pg_trgm + pgvector + RRF)
-- Lưu ý: set search_path = public, extensions để toán tử `%`, `<=>` và hàm `similarity()`
-- trong schema `extensions` luôn phân giải chính xác trên Supabase Cloud.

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
  select f.id as food_id, extensions.similarity(f.name_norm, p.qn) as sim
  from public.foods f, params p
  where (f.owner_id is null or f.owner_id = p.uid)
    and f.name_norm % p.qn
  union all
  -- Nhánh 1b: tên đồng nghĩa / địa phương / viết tắt hóa đơn trên food_aliases.alias_norm
  select a.food_id, extensions.similarity(a.alias_norm, p.qn) as sim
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

grant execute on function public.match_foods(text, extensions.vector, text, text, int)
  to authenticated;
