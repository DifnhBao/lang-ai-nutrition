# LẠNG — Lộ trình triển khai v1 (ROADMAP)

> Phiên bản tài liệu: 1.0 (25/11/2026) · Dự kiến: **6–8 tuần** (1 người làm + AI Agent) · Thiết bị thử nghiệm: **Samsung S23 FE (Android)** trên máy **Windows**
> Tài liệu liên quan: [PRD.md](PRD.md), [ARCHITECTURE.md](ARCHITECTURE.md), [AGENTS.md](../AGENTS.md)

## Quy ước chung cho mọi mốc
- **Định nghĩa “xong” một mốc:** `npx tsc --noEmit` pass (app + functions), `npm run sync:check` pass, có unit test cho logic thuần (và mẫu eval mới khi đổi prompt/luồng), và **chạy kiểm thử thật trên S23 FE** theo checklist của mốc đó.
- **Chiến lược dữ liệu cuốn chiếu:** M1 khởi tạo gọn **50–80 thực phẩm** bạn ăn thật; M2 khởi tạo **~30–40 mẫu eval** cốt lõi; bồi đắp dần qua các mốc M3–M7 hướng tới 200–300 món và ~140 mẫu eval.
- **Mốc hiện tại:** `Hoàn thành v1 (M1–M7)` (đã hoàn thành và kiểm thử toàn bộ M1–M7 trên Samsung S23 FE, chốt báo cáo `tools/eval/reports/v1_summary.md` và `README.md`).

```mermaid
flowchart LR
    M1["M1: Nen mong (Repo, DB, APK, Seed)"] --> M2["M2: Nhap chu (/parse, Hybrid, The)"]
    M2 --> M3["M3: Giong noi (Audio 1-call, Eval)"]
    M3 --> M4["M4: Noi (Me nau, Dau goi y)"]
    M4 --> M5["M5: Anh 1 (Nhan dinh duong)"]
    M5 --> M6["M6: Anh 2 + Tu do (BHX, Maxidi)"]
    M6 --> M7["M7: Do ben v1 (Outbox, Nhac, Bao cao CV)"]
```

---

## M1 — Nền móng: Khung repo, Supabase DB, APK Dev Build, Seed 50–80 món (Tuần 1)

**Mục tiêu:** Chạy thông toàn bộ hạ tầng trên Windows + S23 FE mà không cần Docker, cài đủ toàn bộ native module của v1 vào 1 bản APK duy nhất, có sẵn DB dinh dưỡng bản đầu kèm embedding 768 chiều.

### Đầu việc
1. **Khung repo & cơ chế copy-sync (K1):**
   - Khởi tạo `package.json` gốc (`npm run sync`, `npm run sync:check`), `.gitignore`.
   - Tạo `packages/shared/src/` (schema zod cơ bản, `nutrition.ts`, `units.ts` + unit test).
   - Viết `scripts/sync-shared.mjs` (sao chép sang `apps/mobile/src/shared/` và `supabase/functions/_shared/contracts/`, gắn header `GENERATED`, hỗ trợ `--check`, có tùy chọn tự bỏ đuôi `.ts` cho đích mobile nếu Metro gặp lỗi phân giải).
2. **Supabase cloud dev & Migrations:**
   - Tạo project Supabase `lang-dev`, chạy `npx supabase link`.
   - Viết migration đầy đủ: extensions (`pg_trgm`, `unaccent`, `vector`), hàm `vn_norm` (xử lý chắc `đ/Đ`), toàn bộ 13 bảng, indexes (`gin_trgm_ops` trên cả `foods.name_norm` và `food_aliases.alias_norm`; HNSW `vector_cosine_ops` trên `foods.embedding`), RLS policies, bucket private `eval-media`, và hàm `match_foods()`.
   - Đẩy migration bằng `npx supabase db push`.
   - Kiểm tra tên model Gemini Flash-Lite / Flash / Embedding thực tế trong Google AI Studio, đặt Supabase Secrets (`GEMINI_API_KEY`, `LLM_PROVIDER`, `LLM_MODEL_DEFAULT`, `LLM_MODEL_HARD`, `EMBED_MODEL`, `EMBED_DIM=768`).
3. **Expo App + toàn bộ native modules + EAS APK (K2):**
   - Khởi tạo `apps/mobile` (Expo TypeScript strict, npm).
   - Cài đủ 12 native modules của v1 ngay từ đầu: `expo-dev-client`, `expo-audio`, `expo-camera`, `expo-image-manipulator`, `expo-notifications`, `expo-sqlite`, `expo-file-system`, `expo-web-browser`, `expo-linking`, `expo-crypto`, `@react-native-async-storage/async-storage`, `@react-native-community/netinfo`.
   - Cấu hình `app.json` (scheme `lang`, quyền micro/camera/notification) và `eas.json` (`development` build APK).
   - Cấu hình Google OAuth trong Supabase Auth + redirect URL `lang://auth-callback`.
   - Build APK trên EAS cloud (`npx eas build --profile development --platform android`) và cài lên S23 FE.
   - Làm màn hình đăng nhập Google + màn hình kiểm tra kết nối (hiển thị danh sách thực phẩm đọc từ Supabase).
4. **Python `tools/` nạp 50–80 món đầu tiên + Embedding (K3):**
   - Thiết lập `tools/.venv` + `requirements.txt` + `tools/.env`.
   - Chuẩn bị `tools/data/foods_v1.csv` (50–80 thực phẩm chủ dự án hay ăn nhất: ức gà, ba chỉ, thịt bò, trứng, cơm trắng, yến mạch, chuối, dầu ăn, nước mắm, rau muống, đùi gà, đậu phụ...) có cả dạng sống/chín, `edible_ratio`, `cooked_yield_factor`, `source` (`vn_fct`/`usda`), và danh sách `aliases` (địa phương như ba rọi, hột vịt...).
   - Chạy `seed_db.py` + `embed_foods.py` (768 chiều) nạp lên Supabase.

### File chính cần tạo
- `package.json`, `scripts/sync-shared.mjs`, `packages/shared/src/{index,nutrition,units}.ts`, `packages/shared/src/schemas/{parse,domain,rpc}.ts`
- `supabase/config.toml`, `supabase/migrations/20261125000001_init_schema.sql`, `supabase/migrations/20261125000002_match_foods.sql`, `supabase/functions/deno.json`
- `apps/mobile/{app.json,eas.json,package.json,tsconfig.json}`, `apps/mobile/src/lib/{supabase,auth}.ts`, `apps/mobile/src/screens/LoginScreen.tsx`
- `tools/{requirements.txt,.env.example}`, `tools/data/foods_v1.csv`, `tools/ingest/{parse_vn_fct,fetch_usda,seed_db,embed_foods}.py`

### Tiêu chí kiểm tra trên S23 FE & kỹ thuật
- [x] `npm run sync:check` pass; `npx tsc --noEmit` pass.
- [x] Cài APK lên S23 FE, mở qua `npx expo start --dev-client`, bấm **Đăng nhập bằng Google** → nhận callback `lang://auth-callback` → vào được app và thấy 50–80 món từ Supabase.
- [x] Chạy SQL kiểm tra trực tiếp trên Supabase: `select * from match_foods('ba roi')` trả về *Thịt ba chỉ*; `select * from match_foods('dui ga')` và `match_foods('dau phu')` khớp đúng (xác nhận `vn_norm` xử lý chữ `đ/Đ` và nhánh `trgm` không sót tên chính).
- [x] Kiểm tra 100% dòng trong `foods` đã có `embedding` (không NULL) và RLS chặn đọc dữ liệu của user khác.

---

## M2 — Nhập chữ → Hybrid Search → Thẻ xác nhận → Bảng tổng ngày (Tuần 2)

**Mục tiêu:** Chạy trọn vòng ghi một bữa ăn bằng **chữ**: từ hồ sơ mục tiêu, gõ tự nhiên, bóc tách AI, khớp Hybrid Search, hiện Thẻ xác nhận, lưu atomic đến bảng tổng ngày và ăn lại 1 chạm. Có bộ eval `match` đầu tiên so sánh `trgm_only` vs `hybrid`.

### Đầu việc
1. **Hồ sơ & mục tiêu (F1):**
   - Màn hình Onboarding/Profile tính Mifflin-St Jeor + hướng mục tiêu (tăng/giữ/giảm) + ghi đè thủ công + khẩu phần quen (`bat_com_g`) + mức dầu quen (`default_oil_g`).
2. **Lớp trừu tượng LLM & Edge Functions `/parse` (text), `/match`:**
   - Viết `supabase/functions/_shared/llm/{provider,gemini,prompts,index}.ts` gọi Gemini REST API (`responseSchema` + `batchEmbedContents`).
   - Triển khai `/parse` cho `input.kind = 'text'`, có `Idempotency-Key`, tính dinh dưỡng tất định từ `_shared/contracts/nutrition.ts`, ghi log bắt buộc vào `ai_calls`.
   - Triển khai dự phòng **tầng 1** (top 3 ứng viên khi khớp mờ) và **tầng 3** (AI ước tính có cờ `ai_estimate` + ghi `missing_food_queue`).
   - Triển khai `/match` và deploy cả hai bằng `npx supabase functions deploy --use-api`.
3. **RPC ghi dữ liệu & Thẻ xác nhận (F3, F8):**
   - Migration thêm RPC `commit_meal`, `commit_custom_food`.
   - Giao diện `ConfirmationCard`: hiển thị món khớp + nguồn, chỉnh gram / đổi `[Sống/Chín]` tính lại macro tức thì (không gọi lại AI), chọn trong top 3 ứng viên, đánh dấu rõ `ai_estimate`, tối đa 1 câu hỏi lại.
   - Màn hình “Hôm nay”: thanh tiến độ kcal + P/C/F và **phần còn thiếu**; khu vực **Ăn lại 1 chạm** (món gần đây / món riêng, không gọi AI).
4. **Eval runner v0 (F12 — so sánh Hybrid Search):**
   - Tạo `tools/eval/datasets/match_v1.jsonl` (30–40 câu truy vấn gồm tên chuẩn, từ địa phương như *ba rọi, hột vịt, đậu hũ*, từ sai chính tả nhẹ).
   - Viết `tools/eval/run.py` chạy `--suite match --modes trgm_only,hybrid`, in bảng Top-1 / Recall@3 / MRR / độ trễ, hiệu chỉnh ngưỡng `T1, T2`.

### File chính cần tạo
- `supabase/migrations/20261125000003_rpc_meals.sql`
- `supabase/functions/_shared/{supabase,rate_limit}.ts`, `supabase/functions/_shared/llm/{provider,gemini,prompts,index}.ts`
- `supabase/functions/parse/index.ts`, `supabase/functions/match/index.ts`
- `apps/mobile/src/screens/{HomeScreen,ProfileScreen}.tsx`, `apps/mobile/src/components/{CaptureBar,ConfirmationCard,QuickRepeatList,DaySummary}.tsx`
- `tools/eval/{run.py,metrics.py}`, `tools/eval/datasets/match_v1.jsonl`

### Tiêu chí kiểm tra trên S23 FE & kỹ thuật
- [x] Thiết lập hồ sơ trên S23 FE → thấy mục tiêu kcal/protein tự tính; thử ghi đè protein → bảng tổng ngày cập nhật ngay.
- [x] Gõ *"trưa nay 2 bát cơm, lạng rưỡi ba rọi kho, 2 hột vịt luộc"* → Thẻ xác nhận hiện đúng 3 món kèm macro → đổi 1 món từ `[Chín]` sang `[Sống]` thấy kcal tính lại tức thì → bấm Lưu → bảng “Hôm nay” cộng đúng và giảm phần còn thiếu.
- [x] Gõ 1 nguyên liệu lạ chưa có trong DB → Thẻ hiện cờ **AI ước tính** → sau khi lưu kiểm tra bảng `missing_food_queue` có dòng `pending`.
- [x] Bấm 1 món ở mục **Ăn lại 1 chạm** → ghi ngay trong < 1 giây, không tạo dòng mới trong `ai_calls`.
- [x] Chạy `python -m eval.run --suite match --modes trgm_only,hybrid` ra bảng so sánh hợp lệ và sinh báo cáo markdown.

---

## M3 — Giọng nói đa phương thức 1 lần gọi (Tuần 3)

**Mục tiêu:** Nút micro nhấn giữ ghi âm ngay trên S23 FE, gửi thẳng file âm thanh lên `/parse` nhận bản chép lời + JSON món trong 1 lần gọi, đo độ trễ thực tế.

### Đầu việc
1. **Ghi âm trên Android (`expo-audio`):**
   - Nút micro nhấn giữ (tối đa 30 giây, có đồng hồ đếm & nút hủy trượt), ghi định dạng `m4a/aac` ~16kHz.
   - Đọc base64 gửi thẳng lên `/parse` với `input.kind = 'audio'`; không lưu lên Storage; xóa file tạm sau khi xong (hoặc giữ tạm đến khi đóng Thẻ xác nhận phòng trường hợp bấm “Đưa vào bộ eval” ở M7).
2. **Trải nghiệm phản hồi nhanh:**
   - Hiện khung skeleton Thẻ xác nhận ngay khi thả nút; hiển thị `transcript` phía trên Thẻ để người dùng kiểm tra nhanh AI nghe có đúng không.
3. **Mở rộng prompt giọng nói tiếng Việt:**
   - Bổ sung từ điển đơn vị & cách nói miệng (lạng rưỡi, cân hai, nửa kí, chén/bát, mấy quả...) vào `prompts.ts`.
4. **Eval giọng nói:**
   - Thu 10–15 đoạn nói thực tế của bạn (cả trong bếp/chỗ hơi ồn) đưa vào `tools/eval/datasets/parse_audio_v1.jsonl`; đo độ trễ `p50/p95` từ bảng `ai_calls`.

### File chính cần tạo / sửa
- `apps/mobile/src/lib/audio.ts`, `apps/mobile/src/components/VoiceHoldButton.tsx`
- Cập nhật `supabase/functions/_shared/llm/{gemini,prompts}.ts`, `supabase/functions/parse/index.ts`
- `tools/eval/datasets/parse_audio_v1.jsonl`, cập nhật `tools/eval/run.py` cho `--suite parse`

### Tiêu chí kiểm tra trên S23 FE & kỹ thuật
- [x] Bấm micro trên S23 FE nói *"tối nay ăn 2 chén cơm với 2 lạng ức gà luộc và đĩa rau muống"* → nhận bản chép lời chính xác + Thẻ xác nhận đủ món.
- [x] Thử nói số lẻ & từ địa phương (*"lạng rưỡi ba rọi, nửa kí khoai lang"*) → quy đổi gram đúng (150g, 500g).
- [x] Kiểm tra bảng `ai_calls` có đầy đủ `latency_llm_ms`, `latency_embed_ms`, `latency_match_ms`, `latency_total_ms`, `prompt_tokens`, `output_tokens`.
- [x] Kiểm tra bucket Storage trống (không tự lưu file âm thanh gốc).

---

## M4 — Nồi (Mẻ nấu) & Phân rã món ghép (Tuần 4)

**Mục tiêu:** Hoàn thiện điểm khác biệt cốt lõi **Nồi → Bát** (F4), bao gồm gợi ý dầu mỡ khi nấu (R1b) và dự phòng tầng 2 (phân rã món ghép thành nguyên liệu trong DB).

### Đầu việc
1. **Backend & RPC cho Nồi:**
   - Migration thêm RPC `commit_pot` (ghi `pots` + `pot_ingredients`, tự cập nhật `profiles.default_oil_g` nếu user chỉnh lượng dầu gợi ý) và cập nhật `commit_meal` hỗ trợ dòng `pot_id` + cập nhật `consumed_fraction`.
   - Cập nhật `/parse`: nhận diện ý định `cook` (nguyên liệu mặc định `raw`) và `eat_from_pot` (khớp với danh sách `pots` đang `active` đưa vào prompt).
   - Logic tự chèn dòng **“Dầu ăn”** (cờ `oil_suggestion`) khi `intent === 'cook'` mà chưa có dầu/mỡ, gợi ý lượng theo kiểu nấu (`kho/xào/chiên`) hoặc `profiles.default_oil_g`.
   - Triển khai **dự phòng tầng 2 (R2)**: khi gặp món ghép chưa có trong DB (ví dụ *"bún bò"*, *"cơm tấm sườn"*), LLM phân rã thành nguyên liệu đã có trong DB → người dùng xác nhận → cho phép lưu thành món riêng.
2. **Giao diện Nồi trên S23 FE:**
   - Màn hình `PotsScreen`: danh sách Nồi đang ăn, phần ước tính còn lại, nút nhập/sửa `total_cooked_grams` (nếu có cân), nút “Ăn từ nồi này” (chọn tỷ lệ `1/2`, `1/3`, `1/4`, số suất hoặc gram chín), nút “Đánh dấu đã hết”.
   - Trên Thẻ xác nhận khi tạo Nồi: dòng dầu ăn gợi ý có nút xóa/sửa 1 chạm.

### File chính cần tạo / sửa
- `supabase/migrations/20261125000004_rpc_pots.sql`
- `apps/mobile/src/screens/PotsScreen.tsx`, `apps/mobile/src/components/{PotCard,PotPortionPicker}.tsx`
- Cập nhật `supabase/functions/parse/index.ts`, `supabase/functions/_shared/llm/prompts.ts`

### Tiêu chí kiểm tra trên S23 FE & kỹ thuật
- [x] Nói *"kho 1 cân ba chỉ với 6 quả trứng vịt"* → Thẻ xác nhận nhận ý định **Nấu Nồi**, nguyên liệu ở trạng thái **Sống**, tự thêm dòng **Dầu ăn gợi ý** → sửa dầu thành 15g (hoặc xóa) → Lưu Nồi.
- [x] Mở lại tạo một nồi xào mới → thấy lượng dầu gợi ý đã ghi nhớ thói quen mới.
- [x] Nói *"trưa nay ăn 1/3 nồi thịt kho với 2 bát cơm"* → khớp đúng Nồi vừa tạo, tính macro bằng `1/3` tổng Nồi → Lưu → `pots.consumed_fraction` tăng lên `0.3333`.
- [x] Nhập `total_cooked_grams = 900g` cho một Nồi → ghi *"ăn 250g nồi thịt kho"* → tính đúng tỷ lệ `250 / 900`.
- [x] Nói một món ghép chưa có trong DB (ví dụ *"1 tô bún bò"*) → thấy phân rã thành nguyên liệu có trong DB và cho lưu làm món riêng.

---

## M5 — Ảnh ①: Chụp nhãn dinh dưỡng / bao bì → Món riêng (Tuần 5)

**Mục tiêu:** Dựng xong đường ống camera + nén ảnh trên S23 FE, hỗ trợ quét bảng dinh dưỡng (whey, sữa, yến mạch, sữa chua...) tạo món riêng chính xác 100% theo nhãn (F5).

### Đầu việc
1. **Camera & xử lý ảnh trên app:**
   - Viết `apps/mobile/src/lib/media.ts` dùng `expo-camera` + `expo-image-manipulator`: chụp ảnh, resize cạnh dài ≤ 1024px, nén JPEG chất lượng `0.7`, trả base64 (kiểm tra dung lượng < 400KB).
   - Màn hình/modal chụp ảnh cho chọn nhanh chế độ: **Nhãn dinh dưỡng** (`hint: 'label'`) hoặc **Tem / Hóa đơn** (`hint: 'receipt'`, kích hoạt đầy đủ ở M6).
2. **Đọc nhãn trên `/parse`:**
   - Xử lý `input.kind = 'image'` + `hint = 'label'` → trả `LabelReading` (`basis: 'per_100g' | 'per_serving'`, `serving_size_g`, kcal/P/C/F, `brand`, `product_name`) với cờ `label_read`.
   - Giao diện xác nhận nhãn: bắt buộc làm nổi bật lựa chọn **“Số trên nhãn là cho 100g hay cho 1 khẩu phần (X g)?”**, tự quy đổi về chuẩn `/100g` trước khi gọi `commit_custom_food` (`source = 'label'`).
3. **Eval ảnh nhãn:**
   - Thêm 10–20 ảnh nhãn đồ bạn hay dùng thật (whey, sữa tươi, yến mạch, thanh protein...) vào `tools/eval/datasets/parse_label_v1.jsonl`.

### File chính cần tạo / sửa
- `apps/mobile/src/lib/media.ts`, `apps/mobile/src/screens/CameraCaptureModal.tsx`, `apps/mobile/src/components/LabelConfirmCard.tsx`
- Cập nhật `supabase/functions/_shared/llm/{gemini,prompts}.ts`, `supabase/functions/parse/index.ts`
- `tools/eval/datasets/parse_label_v1.jsonl`

### Tiêu chí kiểm tra trên S23 FE & kỹ thuật
- [x] Chụp nhãn 1 hộp whey / hộp sữa trên S23 FE → đọc đúng kcal, protein, carb, fat và khẩu phần in trên nhãn.
- [x] Thử đổi giữa `trên 100g` và `trên 1 khẩu phần` → số quy đổi `/100g` cập nhật chính xác.
- [x] Lưu thành món riêng (`source = 'label'`) → món xuất hiện ngay trong **Ăn lại 1 chạm** và có thể ghi 1 muỗng bằng 1 chạm.
- [x] Kiểm tra log: kích thước ảnh gửi lên ≤ 1024px; không có file ảnh nào bị tự lưu vào Storage.

---

## M6 — Ảnh ②: Tem cân & Hóa đơn (Bách Hóa Xanh, Maxidi) + Tủ đồ (Tuần 6)

**Mục tiêu:** Chụp tem cân hoặc hóa đơn từ **Bách Hóa Xanh / Maxidi** → bóc tách danh sách nguyên liệu lẻ đưa vào **Tủ đồ** (hoặc trực tiếp sang Nồi), ưu tiên Tủ đồ khi khớp món (F6, F7).

### Đầu việc
1. **Nhận diện hóa đơn & nâng cấp model:**
   - Cập nhật `/parse` cho `hint = 'receipt'`: kích hoạt luật nâng cấp sang `LLM_MODEL_HARD` (Flash) để đọc tốt hóa đơn nhiều dòng/chữ mờ; nhận diện chuỗi `bhx` / `maxidi` / `other`; giữ riêng `raw_label` (ví dụ `UC GA PHI LE`) để học ánh xạ.
   - Bổ sung bảng viết tắt hóa đơn khởi tạo vào `food_aliases` (`kind = 'receipt_abbrev'`, `store = 'bhx' | 'maxidi'`).
2. **RPC & màn hình Tủ đồ (F7):**
   - Migration thêm RPC `commit_pantry`: ghi các món vào `pantry_items`, đồng thời nếu user sửa khớp một `raw_label` sang `food_id` khác thì tự động ghi 1 bản ghi `food_aliases` (`kind = 'receipt_abbrev'`, `owner_id = auth.uid()`) để lần sau khớp ngay.
   - Màn hình `PantryScreen`: xem danh sách nguyên liệu lẻ đang có, nút lưu trữ (archive) khi ăn hết, nút chọn nhiều món từ Tủ đồ → chuyển nhanh sang tạo Nồi hoặc ghi bữa ăn.
   - Kiểm chứng điểm boost của `pantry_items` trong `match_foods()`.
3. **Eval hóa đơn / tem cân:**
   - Thêm 10–20 ảnh tem cân & hóa đơn thật của Bách Hóa Xanh và Maxidi vào `tools/eval/datasets/parse_receipt_v1.jsonl`.

### File chính cần tạo / sửa
- `supabase/migrations/20261125000005_rpc_pantry.sql`
- `apps/mobile/src/screens/PantryScreen.tsx`, `apps/mobile/src/components/ReceiptConfirmCard.tsx`
- Cập nhật `supabase/functions/parse/index.ts`, `supabase/functions/_shared/llm/prompts.ts`
- `tools/eval/datasets/parse_receipt_v1.jsonl`

### Tiêu chí kiểm tra trên S23 FE & kỹ thuật
- [x] Chụp 1 hóa đơn thật của **Bách Hóa Xanh** (hoặc **Maxidi**) có ức gà, trứng, sữa chua, chuối → Thẻ xác nhận nhận ý định **Mua đồ lẻ** (không tự gom thành Nồi), bóc đúng tên + khối lượng → bấm Lưu → xuất hiện trong **Tủ đồ**.
- [x] Sửa 1 dòng viết tắt bị khớp nhầm rồi Lưu → chụp lại cùng dòng viết tắt đó ở lần sau → tự khớp đúng ngay nhờ `food_aliases` vừa học.
- [x] Nói *"ăn 2 lạng ức gà"* → kiểm tra món ức gà trong Tủ đồ đứng hạng #1 (có nhãn “Trong Tủ đồ”).
- [x] Từ màn hình Tủ đồ, chọn 2–3 nguyên liệu bấm “Nấu Nồi” → mở Thẻ tạo Nồi điền sẵn nguyên liệu đó.

---

## M7 — Độ bền & Hoàn thiện v1: Outbox Offline, Nhắc giờ ăn, Nút Eval & Báo cáo CV (Tuần 7–8)

**Mục tiêu:** Đảm bảo app dùng bền hằng ngày ở cả nơi sóng yếu (chợ/hầm gửi xe), có nhắc giờ ăn cục bộ, vòng lặp thu thập mẫu eval ngay trên app, và xuất bộ báo cáo chỉ số đầy đủ cho CV (F10, F11, F12).

### Đầu việc
1. **One-Way Outbox + Idempotency Key (K4, F11):**
   - Khởi tạo bảng `outbox` trong `expo-sqlite` và bộ xử lý nền lắng nghe `@react-native-community/netinfo` + `AppState`.
   - Hỗ trợ 2 nhánh:
     - `capture` (ghi âm / chụp ảnh lúc offline): lưu file tạm + hàng đợi → khi có mạng gửi `/parse` với `Idempotency-Key = outbox.id` → chuyển trạng thái `needs_review` (giữ vững nguyên tắc #1, không tự lưu) + hiện banner *“Có N bữa chờ xác nhận”*.
     - `commit_*` (ăn lại 1 chạm lúc offline): gọi lại RPC với `p_client_id = outbox.id`, đảm bảo không trùng bản ghi.
   - Exponential backoff (tối đa 5 lần thử), tự dọn file tạm sau khi `done`.
2. **Nhắc giờ ăn cục bộ (F10):**
   - Cài đặt giờ nhắc trên `ProfileScreen` (mặc định 07:30, 12:00, 18:30) dùng `expo-notifications`; chạm thông báo mở thẳng nút nhập.
3. **Nút “Đưa vào bộ eval” trên Thẻ xác nhận:**
   - Khi người dùng bấm nút này: tải file âm thanh/ảnh gốc (nếu có) lên private bucket `eval-media/${user_id}/...` và ghi 1 dòng vào `eval_samples` gồm `raw_ai_output` + `expected` (kết quả sau khi bạn sửa).
   - Bổ sung script `tools/eval/pull_samples.py` kéo các mẫu từ `eval_samples` về bộ eval cục bộ.
4. **Chạy Eval tổng kết & xuất báo cáo CV:**
   - Chạy đầy đủ cả `match` (`trgm_only` vs `hybrid`) và `parse` (text, audio, label, receipt).
   - Xuất báo cáo `tools/eval/reports/v1_summary.md` gồm: Top-1 / Recall@3 / MRR (trgm vs hybrid), Item F1, Gram MAE, State/Intent Accuracy, p50/p95 latency, chi phí ước tính/lần ghi, tỷ lệ món không phải sửa (từ `meal_logs.was_edited`).
   - Dọn dẹp, viết `README.md` dự án và chuẩn bị kịch bản demo + tài khoản demo (nếu mở công khai theo chính sách R4).

### File chính cần tạo / sửa
- `apps/mobile/src/lib/{outbox,notifications,evalUpload}.ts`
- `apps/mobile/src/components/PendingDraftsBanner.tsx`
- `tools/eval/pull_samples.py`, `tools/eval/reports/v1_summary.md`
- `README.md`

### Tiêu chí kiểm tra trên S23 FE & kỹ thuật
- [x] **Test offline capture:** bật chế độ máy bay trên S23 FE → nhấn giữ nói 1 bữa ăn + chụp 1 nhãn → thấy báo “Đã lưu vào hàng đợi offline” → tắt chế độ máy bay → sau vài giây hiện banner **“Có 2 mục chờ xác nhận”** (không tự ghi vào nhật ký) → bấm mở Thẻ xác nhận và Lưu thành công.
- [x] **Test chống trùng (idempotency):** bấm Ăn lại 1 chạm lúc offline → giả lập gửi lặp cùng `client_id` 2 lần → kiểm tra DB chỉ có đúng 1 bản ghi `meal_logs`.
- [x] **Test nhắc giờ ăn:** đặt 1 giờ nhắc sau thời điểm hiện tại 2 phút → khóa màn hình S23 FE → nhận thông báo cục bộ → chạm thông báo mở thẳng màn hình nhập.
- [x] **Test “Đưa vào bộ eval”:** sửa 1 món trên Thẻ xác nhận, bấm “Đưa vào bộ eval” → thấy file xuất hiện trong private bucket `eval-media` và dòng mới trong `eval_samples`.
- [x] Có báo cáo `tools/eval/reports/v1_summary.md` đầy đủ số liệu so sánh `trgm_only` vs `hybrid`, độ trễ và chi phí để đưa vào CV.
