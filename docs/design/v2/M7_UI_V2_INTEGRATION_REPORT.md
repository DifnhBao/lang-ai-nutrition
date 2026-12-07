# Tích hợp Product v1.0 M1–M7 với UI/UX Redesign V2

**07/12/2026 · M7 + UI/UX V2 Integration Complete — Pending Owner Integration Acceptance.**

Bản local ở `D:\code\AI\LANG` đã đạt 109/109 test, xuất được bundle Android và đóng gói đủ 82 PNG. Chủ dự án đã nghiệm thu Phase 5 ngày 06/12. Bản hợp nhất cần một lần nghiệm thu riêng trên Galaxy S23 FE.

## Checkpoint và phạm vi

| Vai trò | Commit trước tích hợp | Nhánh backup local |
|---|---|---|
| Feature · parent 1 | `02ac1f4a97ddc556ca08e248aa4a02724254b3dc` | `backup/lang-ui-phase5` |
| Main M7 · parent 2 | `d084fc2b268b807f69e8e54fdad259b99393bcbe` | `backup/lang-main-m7` |
| Merge base | `ac860bd938af4eb9d1d2e716f343eeafcd336486` | |

Hai worktree sạch trước merge. `git ls-remote origin` xác nhận GitHub cùng SHA với hai nhánh local. Feature có 3 commit riêng và main có 4. Hướng tích hợp là main → `feature/ui-ux-redesign-v2`, bằng merge giữ hai parent. Checkpoint sau tích hợp là merge commit chứa chính hồ sơ này. Có thể lấy SHA và hai parent bằng `git log -1 --format="%H %P" -- docs/design/v2/M7_UI_V2_INTEGRATION_REPORT.md` tại checkpoint.

## Xung đột và quyết định tích hợp

Git tạo **33 khối** trong lần merge thực tế. Đây cũng là toàn bộ bốn đường dẫn cả hai nhánh cùng thay đổi kể từ merge base.

| Tệp | Khối | Cách ghép và hành vi cần giữ |
|---|---:|---|
| `App.tsx` | 5 | Shell V2 có bốn tab, dùng lại biểu tượng Tủ đồ của main. Các callback làm mới Home, Nồi và Tủ đồ đi cùng luồng lưu. Shell gắn với tài khoản đăng nhập. Listener nhắc bữa và worker được dọn khi rời phiên. Tín hiệu từ thông báo chờ sheet của tab khác đóng. |
| `CaptureBar.tsx` | 6 | Giữ composer V2 và một recorder do Home quản lý. Notification có thể mở ô chữ khi rảnh. Tín hiệu đến trong lúc Home bận được tiêu thụ để tránh bật bàn phím sau khi thẻ đóng. Chuyển từ Voice sang chữ vẫn giữ draft. |
| `HomeScreen.tsx` | 13 | Ghép capture online/offline, pending banner, OCR hai chế độ, nhãn, hóa đơn và ăn lại vào Home V2. Chờ Voice dismiss trước Confirmation. Phân luồng review theo loại job. Cùng thao tác retry dùng lại UUID. Lỗi lưu bữa/Nồi hiện trong footer và giữ nguyên phần đã chỉnh. |
| `ConfirmationCard.tsx` | 9 | Giữ dòng món, tổng dinh dưỡng, thao tác nhanh, sticky footer và snapshot khi đóng của V2. Nút eval nằm trong vùng cuộn của draft thật. Hành động gửi dùng kết quả đã chỉnh, có khóa gửi trùng và giữ media trong thời gian gửi. |

## Đối chiếu chức năng

| Luồng | Bằng chứng trên bản hợp nhất | Phần cần kiểm tra trên máy |
|---|---|---|
| Đăng nhập, Supabase, shared, RLS | Cây `supabase/`, `packages/shared/` và `tools/` trùng main. Hai Edge Function qua Deno check. Auth điều khiển vòng đời shell và worker. | Đăng xuất giữa lúc đồng bộ, đăng nhập tài khoản khác. |
| Text, Voice, Hybrid Search, dinh dưỡng, Sống/Chín | Giữ JWT, Idempotency-Key, pg_trgm/pgvector/RRF, tính tất định, nguồn và confidence. Tests kiểm tra contracts, đơn vị, dinh dưỡng, handoff của recorder và ảnh theo trạng thái. | Ghi một câu thật, sửa gram, đổi Sống/Chín và xác nhận. |
| Nồi, ăn từ Nồi, phân rã, món riêng, ăn lại | Confirmation V2 dùng các RPC kỹ thuật. Nấu từ Tủ đồ/hóa đơn đi qua bản nháp. Ăn lại gửi cùng payload và UUID khi chuyển sang outbox. | Đối chiếu số bữa, tỷ lệ Nồi, tab đích và dữ liệu sau khi lưu. |
| Nhãn, hóa đơn, Tủ đồ, alias, Pantry Boost | Giữ Camera hai chế độ, các thẻ xác nhận và migration pantry từ main. UUID từng dòng hóa đơn ổn định qua chỉnh sửa, bỏ dòng và mở lại cùng kết quả. Badge phân biệt món đã chọn có trong Tủ đồ với candidate khác có trong Tủ đồ. | OCR ảnh thật, sửa candidate, lưu Tủ đồ, quét lại và Nấu ngay. |
| Outbox, media, idempotency | SQLite trong bộ nhớ chạy SQL của worker thật. Parse → `needs_review`. Ăn lại → commit. Khóa trước khi đợi NetInfo, hủy request theo phiên và chuyển lượt chạy sang đúng tài khoản. Tệp cache được chuyển quyền sở hữu sau khi ghi job thành công. | Airplane mode, reconnect, khởi động lại app, retry và số dòng thực tế. |
| Nhắc bữa và eval | Giữ quyền, chỉnh giờ, nhắc thử, khôi phục lịch, cold-start và handler chạm. Test kiểm tra bỏ callback hết phiên và khử trùng response. Có kiểm tra cấu trúc điểm gọi eval trên thẻ thật, prototype và draft tổng hợp. | Thông báo Android thật, quyền, focus. Chỉ thử upload với đồng ý riêng. |
| UI V2 | Giữ Home, Voice, Design System, Warm Editorial Watercolor, Prototype, FoodIllustration, nguồn ảnh ổn định, Android fadeDuration bằng 0 và Reduce Motion. BottomSheetModal và ConfirmationNutritionSummary trùng Phase 5. D15–D18, V01–V03 tiếp tục có bộ test. | Layout, macro ở chữ lớn, backdrop, bàn phím và cảm nhận chuyển động. |

Các thay đổi ngoài bốn tệp conflict tập trung ở worker/API và notification listener, quyền sở hữu media sau Voice, lỗi lưu và khóa khi gửi eval ở thẻ ảnh, nhận diện từng dòng receipt, hiển thị candidate và trạng thái modal của các tab. Pots và Profile báo trạng thái modal để điều phối notification. Registry và artwork dùng lại từ Phase 5. K1–K4 tiếp tục dùng shared sinh bản sao, Expo dev client, Hybrid Search và SQLite one-way outbox. Package manifests, npm/Deno lockfiles, app.json và eas.json trùng giữa hai parent. Python kế thừa dòng `pillow>=10.0.0` của main.

## Dữ liệu và ảnh

CSV 98 thực phẩm trùng blob của main, `8fa0f7d41632a7305957b6b39c80fc46ae4d0302`. Test nhận diện 80 món gốc bằng `source_ref`, so cả dòng theo hash sau khi sắp xếp. Hai thay đổi có chủ đích trong main là alias thường và alias hóa đơn của rau muống sống (`VN-V01`), cùng alias hóa đơn của cải thìa sống (`VN-V02`). Test xác nhận đúng giá trị mới trước khi so phần còn lại với checkpoint Phase 5.

| Tập | Kết quả |
|---|---|
| 80 món gốc | 40 Exact, 33 Representative, 7 Intentional Safe Fallback. Lookup bằng ref và bằng tên/trạng thái đồng nhất. |
| 18 món M6 | Đối chiếu đủ 18 cặp ref/tên và trạng thái raw. Cả hai cách lookup dùng ảnh nhóm rau củ `fallback_veg_basket`. 17 tên chính thức được bổ sung vào bước chọn ảnh nhóm, xà lách đã có sẵn. |
| Registry | 54 ID minh họa hợp lệ, 82 PNG runtime. |
| Ảnh nguồn | 8 P0 + 50 P1. Khớp tên và SHA-256 từng tệp với blob tại `02ac1f4`, 58/58. |
| PNG runtime | Khớp tên và SHA-256 từng tệp với cùng checkpoint, 82/82. |
| PNG trong Metro | Đọc đường dẫn từ `metadata.json` của Android, băm nội dung file xuất và so cả số lần xuất hiện của mỗi hash với thư mục runtime. Khớp 82/82. |

SHA-256 của danh mục được tính từ các dòng `đường_dẫn<TAB>sha256<LF>` theo thứ tự đường dẫn. Ảnh nguồn đạt `a172b8ca8fc0284793376a87f0427e950824578f18680d1c7e136031cc874ab2`. Runtime đạt `ce733d1965abcca45ef1599be3b0893b6880a2a61d23ed09d3ee8eea428dd712`.

## Kiểm chứng tự động ngày 07/12/2026

| Nhóm | Số PASS theo suite thực chạy | PASS | FAIL | SKIP |
|---|---|---:|---:|---:|
| Shared | Nutrition 15 · Units 7 · Schemas 6 · Outbox/nhắc giờ 8 | 36 | 0 | 0 |
| Mobile | Design System 8 · Home 4 · Illustration 8 · Voice 8 · Bottom Sheet 7 · Confirmation 14 · M7 integration 5 | 54 | 0 | 0 |
| Python | Ingest 5 · Eval metrics 5 · Pull samples 5 · Tổng hợp v1 4 | 19 | 0 | 0 |
| **Tổng** | | **109** | **0** | **0** |

Các suite trên bao gồm 74 test shared/mobile của Phase 5. Test tích hợp thực thi worker với SQLite bộ nhớ, giả lập mạng, thiết bị và RPC. Các test presentation và máy trạng thái chạy thuần. Test kiểm tra điểm gọi eval qua mã UI và test layout qua TSX có giới hạn về giao diện native. Dữ liệu eval local đọc được 54 mẫu match, 8 text, 12 audio, 12 label, 12 receipt và 1 mẫu pulled. Số mẫu mô tả đầu vào. Các chỉ số benchmark trong README thuộc đợt chạy M7 trước đây.

| Kiểm tra | Kết quả |
|---|---|
| `npm run sync:check` | PASS, 7 tệp shared đồng bộ ở cả hai đích. |
| `npm run typecheck` | PASS, TypeScript shared và mobile. Test tích hợp nạp contracts tại đích mobile. |
| `deno check --frozen parse/index.ts match/index.ts` | PASS trong `supabase/functions`. |
| Metro Android Export | PASS bằng Expo CLI hiện có, `EXPO_NO_DOTENV=1` và cấu hình public giả lập. Hermes `index-98b0bd68c1de6c9994558a148b289aea.hbc`, 3.330.734 byte. SHA-256 `eaf99746afa8db21afd4668ad89e5071471793dbb7264ef36a31b090f62061f4`. |
| Git và phạm vi | Index đã giải quyết mọi conflict, kiểm tra marker và whitespace đạt. Đối chiếu tập đường dẫn với hai parent không thiếu tệp. Backend, migration, contracts và dữ liệu ingest/eval khớp main. |
| Lint bổ sung | Mobile chưa có script ESLint. Deno lint đạt cho test tích hợp mới. Trên nhóm 7 tệp kiểm tra bổ sung, `outbox.ts` còn 5 cảnh báo đã có ở main, gồm 2 import type chưa dùng và 3 hàm async không có await. |

## Nghiệm thu trên Samsung Galaxy S23 FE

Dùng dev client hiện có nối Metro của workspace LANG. Mở Metro bằng `npx expo start --dev-client` trong `apps/mobile`. Dùng tài khoản thử và các món dễ nhận diện. Ghi lại checkpoint, thao tác, kết quả quan sát và số bản ghi trước/sau các bước có lưu.

- [ ] **A1 · Home và Voice.** Kiểm tra bốn tab. Mở Voice, hủy, chuyển sang gõ, mở camera rồi quay lại. Ghi một câu thử và đợi Voice đóng hẳn trước khi Confirmation mở. Backdrop và thanh tab nhận chạm sau khi đóng.
- [ ] **A2 · V01–V03.** Vào Cá nhân → Kiểm tra kết nối → Prototype UI V2 → Mục 10. Với chữ lớn, đọc đủ Đạm/TB/Béo. Xóa món, kiểm tra bộ đếm và mở lại mẫu. Đảo Sống → Chín → Sống trên rau/trứng. Thử fixture lỗi lưu và bấm lại sau khi chỉnh. Fixture chỉ thao tác local.
- [ ] **B1 · Camera.** Dùng nhãn và hóa đơn thử, lần lượt chọn đúng chế độ và xem preview. Đối chiếu số in trên nhãn, sửa gram và đổi candidate sai ở hóa đơn. Chụp và parse online sử dụng API của môi trường thử. Lưu nhãn tạo món riêng.
- [ ] **B2 · Chợ → Nồi → Bát.** Lưu hóa đơn đã sửa vào Tủ đồ, kiểm tra số dòng, tên thực phẩm và thông báo alias. Quét lại viết tắt, kiểm tra candidate và nhãn trong Tủ đồ. Thử Nấu ngay từ hóa đơn và tạo draft từ Tủ đồ. Xác nhận tạo Nồi, ăn một phần rồi kiểm tra số bữa. Các lần xác nhận này ghi DB thử.
- [ ] **C1 · Offline.** Bật chế độ máy bay, ghi âm và chụp một ảnh thử, kiểm tra số mục chờ. Khởi động lại app rồi kết nối mạng. Banner phải cho mở từng draft đúng thẻ. Nhật ký chỉ tăng sau khi bấm xác nhận. Reconnect gửi capture tới dịch vụ parse.
- [ ] **C2 · Retry và ăn lại.** Gây lỗi lưu trên thẻ bằng ngắt mạng. Kiểm tra lỗi trong thẻ và giá trị vừa sửa, nối mạng, bấm xác nhận nhanh hai lần. Nhật ký chỉ tăng một. Ăn lại một lần khi offline rồi reconnect và kéo refresh nhiều lần, kiểm tra chỉ thêm một bữa nữa.
- [ ] **C3 · Nhắc bữa.** Ghi lại giờ hiện tại, cấp quyền trên tài khoản thử, đổi giờ, bật/tắt, nhắc thử và mở lại app. Chạm thông báo khi Home rảnh và khi có sheet/camera/ô nhập đang mở. Kiểm tra đúng tab, draft, bàn phím và khôi phục giờ ban đầu. Bước này tạo thông báo thật và thay đổi lịch nhắc.
- [ ] **C4 · Eval.** Kiểm tra prototype và draft dựng từ Tủ đồ/Nấu ngay không có nút eval. Trên thẻ thật, đóng hoặc lưu bình thường và kiểm tra không tạo mẫu. Chỉ khi chủ dự án đồng ý gửi một mẫu thử, bấm **Đưa vào bộ eval**, kiểm tra trạng thái và một dòng trong `eval_samples`. Audio/ảnh sẽ được tải lên private bucket khi bấm. Dùng media được phép chia sẻ.
- [ ] **D · Phiên và độ ổn định.** Với hai tài khoản thử, chuyển tài khoản khi còn job chờ. Đối chiếu banner và nhật ký riêng, đăng nhập lại tài khoản đầu rồi review. Lặp mở/đóng sheet, đổi tab, thử Reduce Motion và bàn phím lớn. Ghi nhận nếu mất draft, có backdrop kẹt, ghi trùng hay giật bất thường.

## Workspace và điều kiện bàn giao

`D:\code\AI\LANG-main` được kiểm kê chỉ đọc. Ngoài file được Git quản lý, có `apps/mobile/.env`, `tools/.env`, `tools/eval/pulled_media/` (1 tệp), `apps/mobile/.expo/`, các thư mục node_modules, Python __pycache__ và `supabase/.temp/` (gồm `cli-latest` và `linked-project.json`). Kiểm kê theo tên và đường dẫn. Các cấu hình, cache và media vẫn ở worktree kỹ thuật.

Checkpoint chỉ nằm trên feature local. Main và tag v1.0.0 trỏ `d084fc2`. Owner Integration Acceptance trên S23 FE là điều kiện trước khi push feature. Việc gỡ LANG-main còn cần checkpoint đã push, xác nhận bảo toàn cấu hình/media local, worktree sạch và quyền của chủ dự án ở bước kế tiếp. Phase 6–9 tiếp tục sau nghiệm thu tích hợp.
