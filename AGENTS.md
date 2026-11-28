# AGENTS.md — Luật làm việc cho mọi phiên agent trong repo LẠNG

> Đọc file này **trước khi** làm bất cứ việc gì. Nếu yêu cầu của người dùng mâu thuẫn với file này hoặc với `docs/`, hãy **hỏi lại** thay vì tự ý làm.

## 1. Sản phẩm trong 5 dòng
- **LẠNG**: app AI ghi dinh dưỡng bữa ăn Việt cực nhanh bằng **giọng nói / chữ / ảnh**.
- **Người dùng lõi (v1):** người tập gym tăng cân/tăng cơ, **tự đi chợ và nấu theo mẻ**. Chính chủ repo là người dùng thật, dùng trên **Samsung S23 FE (Android)**.
- **Luồng đặc trưng:** **Chợ → Nồi → Bát**. Mua nguyên liệu (Tủ đồ) → nấu một mẻ (Nồi) → mỗi bữa ăn một phần Nồi.
- **North Star:** thời gian ghi một bữa < 10 giây; tỷ lệ món được xác nhận mà không phải sửa.
- **Định vị:** “Nói một câu, xong một bữa — tính đúng theo cách người Việt đi chợ và nấu ăn.”

## 2. Bản đồ tài liệu & repo
| Tài liệu | Dùng khi |
|---|---|
| [docs/PRD.md](docs/PRD.md) | Cần biết **làm cái gì**: tính năng, tiêu chí chấp nhận, phạm vi v1/v1.5/v2/Nên tránh |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Cần biết **làm thế nào**: lược đồ DB, RLS, Hybrid Search, hợp đồng JSON, lớp LLM, outbox |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Cần biết **đang ở mốc nào** và tiêu chí xong của mốc đó |
| [docs/UI_UX_SYSTEM.md](docs/UI_UX_SYSTEM.md) | Chuẩn giao diện UX/UI v1 (tokens, ít chữ, phân tầng, thumb-first, thuần RN) |

```
LANG/
├─ AGENTS.md
├─ docs/                        PRD, ARCHITECTURE, ROADMAP
├─ packages/shared/src/         NGUỒN GỐC code dùng chung (zod schemas, tính dinh dưỡng, đơn vị)
├─ scripts/sync-shared.mjs      sao chép shared → các đích (KHÔNG symlink)
├─ apps/mobile/                 Expo (React Native + TS), Android; src/shared/ là GENERATED
├─ supabase/migrations/         SQL: bảng, index, RLS, hàm
├─ supabase/functions/          Edge Functions (Deno); _shared/contracts/ là GENERATED
└─ tools/                       Python: nạp dữ liệu dinh dưỡng, sinh embedding, chạy eval
```

## 3. Nguyên tắc sản phẩm BẤT BIẾN
1. **AI soạn sẵn, người dùng xác nhận.** Không bao giờ tự lưu kết quả AI chưa qua Thẻ xác nhận, kể cả dữ liệu xử lý từ outbox offline.
2. **LLM không tự nghĩ ra số kcal/macro.** LLM chỉ trả về tên món, gram, Sống/Chín, độ tự tin và ý định. Dinh dưỡng luôn được **tra từ DB** rồi tính bằng code tất định (`packages/shared/src/nutrition.ts`). Chỉ có 2 ngoại lệ:
   - **Đọc nhãn (ảnh ①):** được đọc số **in trên nhãn** (`source = 'label'`, cờ `label_read`).
   - **Nguyên liệu chưa có trong DB:** được **ước tính**, nhưng bắt buộc gắn cờ `ai_estimate`, hiện rõ trên giao diện và đẩy vào `missing_food_queue`.
3. **Ảnh trả lời “cái gì”**; “bao nhiêu” đến từ chữ trong ảnh, từ ngữ cảnh (Nồi, Tủ đồ, khẩu phần quen) hoặc từ giọng nói.
4. **Độ tự tin thấp thì hỏi lại tối đa một câu**, không đoán bừa.
5. Mọi dòng dữ liệu dinh dưỡng phải có `source` và `confidence`.

## 4. Quy ước code
- **TypeScript strict** ở cả app lẫn Edge Functions. Tên bảng, cột, biến, API, file viết **tiếng Anh**; chuỗi hiển thị cho người dùng viết **tiếng Việt**; tài liệu viết tiếng Việt.
- **Contract-first:** muốn thêm hoặc sửa dữ liệu trao đổi giữa App và Function thì sửa schema zod trong `packages/shared/src/schemas/` **trước**, chạy `npm run sync`, rồi mới viết code dùng schema đó.
- **KHÔNG BAO GIỜ sửa file có header `GENERATED`** (`apps/mobile/src/shared/**`, `supabase/functions/_shared/contracts/**`). Sửa ở `packages/shared/src` rồi chạy `npm run sync`.
- Code trong `packages/shared/src` chỉ được import `zod` và các file tương đối **có đuôi `.ts`**. Không dùng API riêng của Node, Deno hay React Native. *(Nếu Metro gặp lỗi với đuôi `.ts`, `scripts/sync-shared.mjs` tự bỏ đuôi `.ts` khi chép sang `apps/mobile/src/shared/` và giữ nguyên cho Deno.)*
- **Không gọi Gemini từ app.** API key chỉ nằm trong secrets của Edge Functions và trong `tools/.env`.
- **Tên model AI chỉ lấy từ biến môi trường** (`LLM_MODEL_DEFAULT`, `LLM_MODEL_HARD`, `EMBED_MODEL`, `EMBED_DIM`). Không hard-code tên model.
- Mọi lời gọi AI **phải** ghi một dòng vào `ai_calls` (model, token, độ trễ, thành công/lỗi).
- Mọi lệnh ghi dữ liệu từ app phải mang **`client_id` (UUID)** để chống trùng. Mọi request `/parse` phải có header **`Idempotency-Key`**.
- Mọi thay đổi DB đều đi qua **file migration mới** trong `supabase/migrations/`; không sửa migration đã push. Bảng mới **bắt buộc bật RLS** và có policy.
- Edge Functions dùng **JWT của người dùng** (RLS vẫn áp dụng). Không dùng service role trong Functions, trừ khi tài liệu ghi rõ.
- Không lưu file âm thanh/ảnh gốc vào Storage, trừ khi người dùng bấm **“Đưa vào bộ eval”**.
- Trình quản lý gói: **npm** (không dùng pnpm/yarn, không dùng workspace/symlink). Python: `venv` + `requirements.txt` trong `tools/`.

## 5. Quy tắc phạm vi
- Luôn xem [docs/ROADMAP.md](docs/ROADMAP.md) để biết mốc hiện tại; **chỉ làm việc thuộc mốc đó**.
- Không tự ý làm tính năng thuộc v1.5, v2 hoặc danh sách “Nên tránh” trong PRD.
- Muốn thêm một tính năng vào v1 thì phải đề xuất bỏ bớt một tính năng khác, và để người dùng quyết định.
- Thêm native module mới sau Mốc 1 nghĩa là **phải build lại APK** (tốn lượt EAS). Phải nói rõ điều này với người dùng trước khi thêm.

## 6. Lệnh thường dùng (Windows, PowerShell)
```powershell
npm run sync                      # (thư mục gốc) sao chép packages/shared → các đích
npm run sync:check                # báo lỗi nếu bản sao lệch nguồn; chạy trước commit/deploy
cd apps/mobile; npx expo start --dev-client          # thêm --tunnel nếu điện thoại không thấy máy
cd apps/mobile; npx eas build --profile development --platform android   # build APK dev (cloud)
npx supabase db push              # áp migration lên project Supabase dev (không cần Docker)
npx supabase functions deploy parse --use-api        # deploy Edge Function không cần Docker
cd tools; .\.venv\Scripts\python -m eval.run --suite match --modes trgm_only,hybrid
```

## 7. Định nghĩa “xong” cho một đầu việc
- [ ] `npx tsc --noEmit` pass (app và functions); `npm run sync:check` pass.
- [ ] Logic thuần (dinh dưỡng, đơn vị, ánh xạ) có unit test; hành vi AI có **ít nhất 1 mẫu eval mới** nếu đổi prompt hoặc luồng.
- [ ] Có giao diện thì đã **thử thật trên S23 FE**.
- [ ] Cập nhật `docs/` nếu thay đổi hợp đồng, lược đồ hoặc phạm vi.
