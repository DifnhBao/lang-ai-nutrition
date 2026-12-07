# Tích hợp Product v1.0 M1–M7 với UI/UX Redesign V2

**07/12/2026 · M7 + UI/UX V2 Integration — CLOSED — Owner Accepted with Documented Known Issue.**

Bản local ở `D:\code\AI\LANG` đã đạt 109/109 test, xuất được bundle Android và đóng gói đủ 82 PNG. Chủ dự án đã nghiệm thu Phase 5 ngày 06/12. Chủ dự án đã nghiệm thu riêng bản hợp nhất trên Galaxy S23 FE và chấp nhận bảo lưu vấn đề bóc tách nguyên liệu.

## Checkpoint và phạm vi

| Vai trò | Commit trước tích hợp | Nhánh backup local |
|---|---|---|
| Feature · parent 1 | `02ac1f4a97ddc556ca08e248aa4a02724254b3dc` | `backup/lang-ui-phase5` |
| Main M7 · parent 2 | `d084fc2b268b807f69e8e54fdad259b99393bcbe` | `backup/lang-main-m7` |
| Merge base | `ac860bd938af4eb9d1d2e716f343eeafcd336486` | |

Hai worktree sạch trước merge. `git ls-remote origin` xác nhận GitHub cùng SHA với hai nhánh local. Feature có 3 commit riêng và main có 4. Hướng tích hợp là main → `feature/ui-ux-redesign-v2`, bằng merge giữ hai parent. Checkpoint đã nghiệm thu là `ce9a760e40f4f3460f20d946dc054f43fa7d6a68`. Commit tài liệu nghiệm thu được tạo sau checkpoint này.


## Xung đột và quyết định tích hợp

Git tạo **33 khối** trong lần merge thực tế. Đây cũng là toàn bộ bốn đường dẫn cả hai nhánh cùng thay đổi kể từ merge base.

| Tệp | Khối | Cách ghép và hành vi cần giữ |
|---|---:|---|
| `App.tsx` | 5 | Shell V2 có bốn tab, dùng lại biểu tượng Tủ đồ của main. Các callback làm mới Home, Nồi và Tủ đồ đi cùng luồng lưu. Shell gắn với tài khoản đăng nhập. Listener nhắc bữa và worker được dọn khi rời phiên. Tín hiệu từ thông báo chờ sheet của tab khác đóng. |
| `CaptureBar.tsx` | 6 | Giữ composer V2 và một recorder do Home quản lý. Notification có thể mở ô chữ khi rảnh. Tín hiệu đến trong lúc Home bận được tiêu thụ để tránh bật bàn phím sau khi thẻ đóng. Chuyển từ Voice sang chữ vẫn giữ draft. |
| `HomeScreen.tsx` | 13 | Ghép capture online/offline, pending banner, OCR hai chế độ, nhãn, hóa đơn và ăn lại vào Home V2. Chờ Voice dismiss trước Confirmation. Phân luồng review theo loại job. Cùng thao tác retry dùng lại UUID. Lỗi lưu bữa/Nồi hiện trong footer và giữ nguyên phần đã chỉnh. |
| `ConfirmationCard.tsx` | 9 | Giữ dòng món, tổng dinh dưỡng, thao tác nhanh, sticky footer và snapshot khi đóng của V2. Nút eval nằm trong vùng cuộn của draft thật. Hành động gửi dùng kết quả đã chỉnh, có khóa gửi trùng và giữ media trong thời gian gửi. |

## Đối chiếu chức năng

| Luồng | Bằng chứng trên bản hợp nhất | Nội dung đối chiếu trên máy |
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

Chủ dự án xác nhận các kết quả dưới đây trên checkpoint `ce9a760`.

| Nhóm | Kết quả chủ dự án xác nhận |
|---|---|
| A1 · Home, Voice và Modal | PASS trong phạm vi giao diện và tích hợp. Ca cá nục kho cà chua có hạn chế về độ bao phủ nguyên liệu. |
| A2 · Confirmation V2 | PASS |
| B1 · Camera và OCR | PASS |
| B2 · Chợ → Nồi → Bát | PASS |
| C1 · Offline → Reconnect | PASS |
| C2 · Retry và chống lưu trùng | PASS |
| C3 · Nhắc bữa ăn | PASS |
| C4 · Eval và quyền riêng tư | PASS trong phạm vi thực tế đã kiểm thử. |
| D · Phiên đăng nhập và độ ổn định | PASS |

### Phiên điều tra độ bao phủ nguyên liệu

Với câu “Ăn cơm với cá nục kho cà chua”, thẻ chỉ hiển thị cơm trắng và cá nục chín. Phiên điều tra đạt 40 fixture qua `/parse` giả lập và 27 test liên quan. Hai checkpoint có cùng hành vi qua fixture, chưa có bằng chứng V2 làm mất nguyên liệu có trong phản hồi. Thiếu JSON của lượt gọi thật nên nguyên nhân cụ thể vẫn chưa xác minh. Chủ dự án chấp nhận ghi nhận và hoãn cải tiến. [LANG-KI-007](problems/KNOWN_ISSUES.md#lang-ki-007--bỏ-sót-nguyên-liệu-được-nhắc-rõ-trong-món-đã-chế-biến)

Kết quả của phiên điều tra được ghi riêng với 109/109 test của phiên tích hợp. Kết quả nghiệm thu xác nhận các luồng đã thử trên thiết bị. Benchmark lịch sử, đo FPS và các hạng mục Pending QA cần bằng chứng riêng tiếp tục được theo dõi. [Hồ sơ Phase 5](PHASE_5_WALKTHROUGH.md) · [Danh sách Device QA](problems/KNOWN_ISSUES.md#5-device-qa-và-giới-hạn-chưa-xác-minh--không-phải-bug-đã-xác-nhận)

## Workspace và điều kiện bàn giao

**Single Workspace Consolidation Complete — Ready for Phase 6.** `D:\code\AI\LANG` là worktree duy nhất. Checkpoint `ce9a760` và commit nghiệm thu `2105e3d` đã được xác minh trên GitHub trước khi gỡ `LANG-main`. `main` và tag `v1.0.0` trỏ `d084fc2`. Hai backup refs local giữ nguyên SHA ban đầu.

- Kiểm kê 136 tệp tracked của LANG-main và toàn bộ nhóm untracked/ignored. Working tree kỹ thuật sạch trước khi gỡ. Hai file `.env` và `supabase/.temp/linked-project.json` trùng byte với LANG. Metadata thiết bị Expo khác nhau nên giữ bản hoạt động của LANG và lưu cả hai bản. Một ảnh eval đã được sao chép vào `tools/eval/pulled_media/` trong LANG và đối chiếu SHA-256. Các dependency, cache và trạng thái CLI có thể tái tạo được kiểm kê tại chỗ.
- Bản sao lưu ở `%LOCALAPPDATA%\LANG\backups\2026-12-07-ce9a760`, ngoài hai worktree và ngoài Git. Manifest nội bộ xác minh các bản sao và ảnh eval. Quyền truy cập thư mục sao lưu giới hạn cho chủ tài khoản, SYSTEM và Administrators.
- LANG dùng cấu hình mobile và Supabase cục bộ, dependencies npm và Python venv của chính nó. Kiểm tra Expo config đạt. Sau khi gỡ, chạy lại `pip check`, đồng bộ contracts, TypeScript, Deno frozen và 109 test hiện hữu. Tất cả đạt. Metadata Git dùng chung ở `LANG/.git`. Junction dependency do npm tạo trong từng workspace trỏ về chính workspace đó.
- Lượt gỡ đầu gặp giới hạn đường dẫn Windows và bỏ đăng ký worktree trước khi dọn hết tệp. Đã kiểm kê phần dư, khôi phục đăng ký cùng các tệp tracked bị dọn dở, kiểm tra sạch và gỡ thành công bằng `git -c core.longpaths=true worktree remove`. Cả thư mục cũ và đăng ký Git đã được gỡ.

Công việc còn lại theo trình tự Phase 6 Nồi của tôi, Phase 7 Cá nhân, Phase 8 Tủ đồ và Phase 9 Final Visual QA. [Bàn giao](LANG_CODEX_HANDOFF.md#7-backlog-uiux-còn-lại)
