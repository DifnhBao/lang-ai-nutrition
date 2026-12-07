# LẠNG — AI Ghi Dinh Dưỡng Bữa Ăn Việt (Chợ → Nồi → Bát)

> **“Nói một câu, xong một bữa — tính đúng theo cách người Việt đi chợ và nấu ăn.”**
>
> Ứng dụng Android (Expo React Native + TypeScript) kết hợp Supabase (Postgres `pg_trgm` + `pgvector` + Edge Functions Deno) và Gemini Multimodal để ghi nhật ký dinh dưỡng tiếng Việt cực nhanh bằng **giọng nói, chữ hoặc ảnh**, tối ưu cho người tập gym tăng cơ tự đi chợ và nấu theo mẻ.

---

## 1. Giá trị sản phẩm & Luồng đặc trưng: Chợ → Nồi → Bát

Các app đếm calo phổ biến thường bắt người dùng tìm từng món bằng tiếng Anh và cân từng bữa lẻ. **LẠNG** thiết kế đúng theo vòng đời bếp Việt:

1. **Chợ → Tủ đồ (`purchase`):** Chụp hóa đơn/tem cân siêu thị (**Bách Hóa Xanh, Maxidi**) → bóc tách nguyên liệu sống đưa vào **Tủ đồ** để ưu tiên khớp món ở các bữa sau (và tự học tên viết tắt hóa đơn như `UC GA PHI LE`).
2. **Nồi (`cook`):** Nói/gõ nguyên liệu sống cho cả mẻ nấu (*“kho 1 cân ba rọi với 6 hột vịt”*) → tính tổng dinh dưỡng cả nồi (tự gợi ý dầu ăn theo thói quen nấu).
3. **Bát (`eat_from_pot` / `meal`):** Mỗi bữa chỉ cần nói *“trưa nay ăn 1/3 nồi thịt kho với 2 bát cơm”* hoặc chạm **Ăn lại 1 chạm** (< 1 giây, không gọi AI).

---

## 2. Kiến trúc hệ thống

```mermaid
flowchart LR
    APP["Expo Android App (S23 FE)<br/>Voice · Camera · SQLite Outbox · Notifications"] -->|"JWT + Idempotency-Key<br/>(text / audio / image)"| PARSE["Supabase Edge Function /parse<br/>(Deno TS + Zod Contracts)"]
    APP -->|"JWT + client_id<br/>(Atomic RPCs)"| DB[("Supabase Postgres<br/>pg_trgm + pgvector HNSW + RLS")]
    PARSE -->|"1-call Multimodal + Batch Embed (768d)"| LLM["LlmProvider Abstraction<br/>(Gemini Flash-Lite / Flash Escalation)"]
    PARSE -->|"match_foods() RRF + log ai_calls"| DB
    APP -.->|"Opt-in: Dua vao bo eval"| ST["Supabase Storage<br/>Private bucket eval-media"]
    PY["tools/ Python<br/>VN FCT + USDA Ingest · Eval · Telemetry"] -->|"Service Role / Eval JWT"| DB
    PY -->|"Eval Suites"| PARSE
```

---

## 3. Các quyết định kỹ thuật nổi bật

- **Không để AI tự bịa kcal/macro (Deterministic Nutrition Engine):**
  - LLM chỉ trả về cấu trúc có ép schema (`responseSchema` + `zod`): tên món, khối lượng (gram), trạng thái `raw`/`cooked`, ý định và độ tự tin.
  - Kcal và P/C/F được tra từ DB dinh dưỡng lai (**VN FCT + USDA**, 98 thực phẩm cốt lõi) và tính bằng code thuần tất định (`packages/shared/src/nutrition.ts`), có xử lý **tỷ lệ thải bỏ** (`edible_ratio`) và **hệ số chín** (`cooked_yield_factor`).
  - Chỉ có 2 ngoại lệ có kiểm soát: **Ảnh ① Đọc nhãn** (`label_read`, quy đổi bắt buộc giữa `/100g` và `/khẩu phần`) và **Món ngoài DB** (`ai_estimate`, gắn cờ hiển thị rõ và đẩy vào `missing_food_queue`).
- **Hybrid Search tiếng Việt (`pg_trgm` + `pgvector` HNSW + RRF):**
  - Hàm `vn_norm()` xử lý triệt để dấu tiếng Việt và chữ `đ/Đ` (`IMMUTABLE` dùng được cho generated column + GIN index).
  - Kết hợp nhánh từ vựng (`foods.name_norm` + `food_aliases.alias_norm`) và nhánh ngữ nghĩa (`embedding vector(768)` HNSW cosine) qua **Reciprocal Rank Fusion (RRF)**, cộng điểm ưu tiên **Tủ đồ** (`+0.004`), **món riêng** (`+0.002`), và **trạng thái sống/chín** (`+0.003`).
  - **Tự học viết tắt hóa đơn:** khi người dùng sửa khớp 1 dòng viết tắt trên hóa đơn rồi lưu `commit_pantry`, hệ thống tự ghi alias `kind = 'receipt_abbrev'` cho user để lần sau khớp Top-1 ngay.
- **1-call Multimodal & Model Escalation:**
  - Giọng nói (`expo-audio` `m4a/aac` ≤ 30s) gửi thẳng 1 lần gọi lên `/parse` nhận đồng thời bản chép lời + JSON món (không tách pipeline STT → LLM để giảm độ trễ).
  - Ảnh nén cục bộ cạnh dài ≤ 1024px JPEG 0.7 (`expo-image-manipulator`), hỗ trợ đọc nhãn dinh dưỡng và hóa đơn nhiều dòng; tự nâng cấp từ `LLM_MODEL_DEFAULT` lên `LLM_MODEL_HARD` khi `hint === 'receipt'`, JSON lỗi schema hoặc độ tự tin thấp (`< 0.65`).
- **Contract-first & 1 bản APK xuyên suốt 7 mốc trên Windows (không Docker):**
  - Nguồn chuẩn duy nhất tại `packages/shared/src/` (TS thuần + Zod), đồng bộ sang Mobile và Deno Edge Functions qua `scripts/sync-shared.mjs` (copy-sync thay vì symlink để tránh xung đột Metro/Deno trên Windows, kiểm định bằng `npm run sync:check`).
  - Toàn bộ 12 native modules của v1 được đóng gói trong 1 bản EAS Dev APK ngay từ Mốc 1; migration và Edge Functions đẩy trực tiếp lên Supabase cloud (`db push`, `functions deploy --use-api`).
- **One-Way SQLite Outbox & Idempotency chống trùng:**
  - Khi mất mạng, ghi âm/chụp ảnh được lưu vào bảng `outbox` (`expo-sqlite`) kèm file tạm; khi có mạng (`NetInfo` / `AppState`), worker tự gửi `/parse` với `Idempotency-Key = outbox.id` và chuyển về `needs_review` (giữ vững nguyên tắc **AI soạn sẵn, người dùng xác nhận**, không bao giờ tự lưu).
  - Mọi thao tác ghi (`commit_meal`, `commit_pot`, `commit_pantry`, `commit_custom_food`) đều chạy atomic RPC với `unique (user_id, client_id)`.
- **Quyền riêng tư Opt-in cho dữ liệu Eval:**
  - Mặc định không lưu âm thanh/ảnh gốc lên Storage. Chỉ khi người dùng chủ động bấm **“Đưa vào bộ eval”** trên Thẻ xác nhận, file mới được tải lên private bucket `eval-media/${user_id}/...` kèm `raw_ai_output` và `expected`, sau đó kéo về cục bộ qua `tools/eval/pull_samples.py` (thư mục `tools/eval/pulled_media/` được `.gitignore`).

---

## 4. Kết quả Benchmark & Vận hành v1 (Số liệu đo thực tế)

> Toàn bộ số liệu dưới đây được trích nguyên trạng từ [tools/eval/reports/v1_summary.md](tools/eval/reports/v1_summary.md), đo trực tiếp trên Supabase `lang-dev` (DB 98 thực phẩm, Edge Functions production) và thiết bị **Samsung S23 FE**.

### 4.1 Hybrid Search (`trgm_only` vs `hybrid` — 54 truy vấn trên DB 98 món)

| Mode | Top-1 Accuracy | Recall@3 | MRR | Rỗng (0 kết quả) | p50 latency (ms) | p95 latency (ms) |
|---|---:|---:|---:|---:|---:|---:|
| `trgm_only` | **96.3%** (52/54) | 96.3% (52/54) | 0.9630 | 1 | 220.0 | 567.4 |
| `hybrid` | **94.4%** (51/54) | **98.2%** (53/54) | 0.9630 | **0** | 562.0 | 620.8 |

Phân rã theo nhóm truy vấn (`Tag`):
- `receipt_abbrev` (8 mẫu: `UC GA PHI LE`, `DUI TOI GA NHAP KHAU`, `XA LACH LOLO XANH`, `NGO RI`, `BAU SAO`, `KHO QUA`...): **100.0%** Top-1 trên cả hai chế độ.
- `regional` (18 mẫu: *ba rọi, hột vịt, đậu hũ, mướp đắng, rau mùi, bí xanh...*): **100.0%** Top-1 trên cả hai chế độ.
- `semantic` (7 mẫu: *lườn gà, bột đạm thể hình, nấm enoki...*): `hybrid` nâng Top-1 & Recall@3 từ **71.4% → 85.7%** và xóa hoàn toàn kết quả rỗng (**1 → 0**).
- `typo` (6 mẫu): `trgm_only` 100.0% / 100.0%; `hybrid` 83.3% Top-1 / **100.0% Recall@3**.

### 4.2 Chất lượng `/parse` (Bộ chuẩn chữ & Mẫu ảnh nhãn thật từ S23 FE)

| Bộ đánh giá | Số mẫu chạy | Intent Acc | Item F1 (P / R) | Gram MAE % | State Acc | Flag Acc | p50 Total (ms) | Chi phí TB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `parse_text_v1.jsonl` (meal / cook / pot / composite / unknown) | 8 | **100.0%** | **0.8780** (0.947 / 0.818) | **4.95%** | **100.0%** | 85.7% | **2996 ms** | \$0.000333 (~8.5đ) |
| `pulled_samples.jsonl` (ảnh nhãn thật kéo từ `eval_samples`) | 1 (`image_label`) | **100.0%** | Basis Acc: **100.0%** | kcal MAE: **0.0%** | Macro MAE: P 1.0g / C 0g / F 0g | — | **3976 ms** | \$0.000209 (~5.3đ) |

> **Trạng thái minh bạch với các bộ dataset media mẫu khung:** `parse_audio_v1.jsonl` (12 mẫu khung), `parse_label_v1.jsonl` (12 mẫu khung), và `parse_receipt_v1.jsonl` (12 mẫu khung) hiện có `0` file media cục bộ nên được bỏ qua khi chạy eval (không ước lượng hay bịa số liệu).

### 4.3 Vận hành thực tế từ Supabase (`ai_calls` & `meal_logs`)

| Chỉ số vận hành | Giá trị đo thực tế |
|---|---:|
| Tổng số lần gọi AI (`ai_calls`) | **76** (`success`: **89.5%**, `escalated`: **13.2%**) |
| Tổng token tiêu thụ (prompt / output) | `170,830` / `23,341` |
| Chi phí ước tính trung bình / lần gọi | **\$0.000261** (~**6.65 VND**) |
| Độ trễ tổng `p50 / p95` theo `input_kind` | `text`: **3280.5 / 8785.0 ms** (46 lượt) · `audio`: **4250.0 / 14411.5 ms** (10 lượt) · `image`: **8038.0 / 23996.7 ms** (20 lượt) |
| Tổng số bữa đã ghi (`meal_logs`) | **11** |
| **Tỷ lệ bữa không phải sửa** (`1 - avg(was_edited)`) | **90.9%** toàn bộ (10/11) · **88.9%** riêng bữa qua AI (8/9) |
| Mẫu thu được từ nút opt-in **Đưa vào bộ eval** (`eval_samples`) | **1** (`image_label=1`) |

---

## 5. Cấu trúc thư mục

```text
LANG/
├─ AGENTS.md                     # Quy chuẩn kỹ thuật & sản phẩm
├─ docs/                         # PRD.md, ARCHITECTURE.md, ROADMAP.md, UI_UX_SYSTEM.md
├─ packages/shared/src/          # Nguồn gốc duy nhất: zod schemas, nutrition.ts, units.ts
├─ scripts/sync-shared.mjs       # Copy-sync packages/shared -> mobile & Deno functions
├─ apps/mobile/                  # Expo Android App (TS strict, SQLite Outbox, Voice, Camera)
├─ supabase/
│  ├─ migrations/                # SQL schema (13 bảng), vn_norm, RLS, match_foods, commit_* RPCs
│  └─ functions/                 # Deno Edge Functions: /parse, /match, _shared/llm/
└─ tools/
   ├─ data/                      # foods_v1.csv (98 món), portion_units_v1.csv
   ├─ ingest/                    # seed_db.py, embed_foods.py (768d)
   ├─ eval/                      # run.py, metrics.py, pull_samples.py, summarize_v1.py, reports/
   └─ tests/                     # Unit tests (ingest, metrics, pull_samples, summarize_v1)
```

---

## 6. Hướng dẫn cài đặt & chạy local (Windows PowerShell)

### 6.1 Đồng bộ & kiểm tra shared contracts
```powershell
npm run sync
npm run sync:check
npm run test:shared
npm run typecheck
```

### 6.2 Supabase (Database + Edge Functions, không cần Docker)
```powershell
npx supabase link --project-ref <your-project-ref>
npx supabase db push
npx supabase secrets set GEMINI_API_KEY=<key> LLM_PROVIDER=gemini LLM_MODEL_DEFAULT=<model> LLM_MODEL_HARD=<model> EMBED_MODEL=<model> EMBED_DIM=768
npx supabase functions deploy parse --use-api
npx supabase functions deploy match --use-api
```

### 6.3 Mobile App (Expo Dev Client trên Android)
```powershell
cd apps/mobile
# Tạo apps/mobile/.env từ .env.example (EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY)
npm install
npx expo start --dev-client
```

### 6.4 Python Ingest & Eval (`tools/`)
```powershell
cd tools
# Tạo tools/.env từ .env.example
pip install -r requirements.txt

# Nạp DB & sinh embedding 768 chiều
python -m ingest.seed_db
python -m ingest.embed_foods

# Kéo mẫu opt-in từ eval_samples + chạy Eval + xuất báo cáo tổng kết v1
python -m eval.pull_samples
python -m eval.run --suite match --modes trgm_only,hybrid
python -m eval.run --suite parse --dataset eval/datasets/parse_text_v1.jsonl
python -m eval.summarize_v1
python -m unittest discover -s tests -v
```

---

## 7. Kịch bản Demo v1 (5 phút trên Samsung S23 FE)

1. **Phút 1 — Ghi bữa bằng giọng nói (1-call Multimodal):** Nhấn giữ nút micro nói *“trưa nay ăn 2 bát cơm, lạng rưỡi ba rọi kho, 2 hột vịt luộc”* → hiện bản chép lời + Thẻ xác nhận đủ 3 món → thử đổi `[Chín/Sống]` thấy macro tính lại tức thì không gọi AI → bấm Lưu → Bảng “Hôm nay” cập nhật phần kcal/protein còn thiếu.
2. **Phút 2 — Luồng Nồi → Bát:** Nói *“kho 1 cân ba chỉ với 6 quả trứng vịt”* → nhận ý định **Nấu Nồi** + tự gợi ý dòng **Dầu ăn** → Lưu Nồi → ghi *“ăn 1/3 nồi thịt kho với 2 bát cơm”* → thấy thanh tiến độ Nồi tăng lên `33%`.
3. **Phút 3 — Ảnh ① Nhãn & Ảnh ② Hóa đơn + Tủ đồ:** Quét nhãn 1 hộp sữa/whey → xác nhận `/100g` hay `/khẩu phần` → lưu làm món riêng vào **Ăn lại 1 chạm**. Chụp hóa đơn Bách Hóa Xanh → bóc tách vào **Tủ đồ** và tự học viết tắt hóa đơn khi sửa khớp.
4. **Phút 4 — Độ bền Offline (SQLite Outbox):** Bật chế độ máy bay → ghi âm 1 bữa + bấm Ăn lại 1 chạm → tắt máy bay → tự đồng bộ không trùng bản ghi và hiện banner **“Có 1 mục chờ xác nhận”** (không tự lưu kết quả AI).
5. **Phút 5 — Vòng lặp Eval & Telemetry:** Bấm **“Đưa vào bộ eval”** trên Thẻ xác nhận → chạy `python -m eval.pull_samples` và mở [v1_summary.md](tools/eval/reports/v1_summary.md) xem số liệu Hybrid Search, độ trễ và chi phí thực tế.
