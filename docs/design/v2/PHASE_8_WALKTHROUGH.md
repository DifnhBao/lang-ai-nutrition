# LẠNG · Phase 8 — Tủ đồ và giao diện hỗ trợ

**Phase 8 — CLOSED — Owner Accepted in Tested UI/UX Scope.**

Ngày 08/12/2026, chủ dự án nghiệm thu phạm vi UI/UX đã kiểm chứng qua báo cáo retest và bằng chứng trực quan trên Samsung Galaxy S23 FE. QA8-01 đến QA8-05 đã xử lý và kiểm thử lại đạt. Kết quả gồm 151/151 test mã và 21/21 ca thiết bị đã thực thi (17 Prototype, 4 smoke production). 12/12 ca targeted thuộc một lượt riêng. Đối chiếu giữ nguyên 98 thực phẩm, 58/58 ảnh nguồn và 82/82 PNG runtime theo SHA-256. 82/82 PNG đóng gói khớp runtime.

L01–L05 giữ **BLOCKED** và L06 giữ **NOT RUN**. Preview Camera thật và các ca live còn lại chuyển sang Final QA Phase 9.

07/12/2026 · Nhánh `feature/ui-ux-redesign-v2` · Workspace `D:\code\AI\LANG`.

Phase 7 — **CLOSED — Owner Accepted**. Chủ dự án xác nhận T01–T06 trên Samsung Galaxy S23 FE, gồm T05 Nhắc bữa ăn. Checkpoint `621416926584ebf436c5004efada2421ed9db01d` đã được push và đối chiếu SHA với GitHub. Working tree sạch trước khi bắt đầu Phase 8. Baseline v1 `main` và tag `v1.0.0` ở `d084fc2`. [Hồ sơ Phase 7](PHASE_7_WALKTHROUGH.md)

## 8A · Audit tập trung

| Khu vực | Chức năng và giao diện trước Phase 8 | Thay đổi UI và rủi ro cần kiểm tra |
|---|---|---|
| Tủ đồ | API trả hai nhóm nguyên liệu. Danh sách đang có hỗ trợ chọn nhiều, lưu trữ, tạo nháp Nồi hoặc bữa. Các mục lưu trữ nằm trong danh sách thu gọn. | Dùng hai tab trên dữ liệu đã tải, hình nguyên liệu 48dp và thanh hành động tách khỏi vùng cuộn. Bảo toàn lựa chọn, khôi phục, tải im lặng, làm mới theo tab/tài khoản, và khối lượng mua trong payload nháp. |
| Hóa đơn | Có cửa hàng, khớp gợi ý, tìm thực phẩm, sửa gram, xóa dòng, lưu vào Tủ đồ hoặc Nấu Nồi. | Dòng ảnh và tên tách thông tin OCR, cảnh báo và alias. Rủi ro chính là mất UUID, mất chỉnh sửa khi retry hoặc mở chồng hai thẻ khi Nấu Nồi. |
| Nhãn | Sửa các trường đọc từ ảnh, xác định cơ sở, quy đổi và xác nhận lưu món riêng. | Phân biệt phần nhập số trên nhãn với bản xem trước/100 g. Bảo toàn idempotency, validation và form qua lỗi; thử nhập khi bàn phím mở. |
| Máy ảnh | Cả Home và Tủ đồ dùng `CameraCaptureModal`. Home mở chế độ nhãn, Tủ đồ mở hóa đơn. Camera bàn giao URI đã nén cùng mode. | Cùng lớp trình bày cho hai chế độ, quyền và preview. Canh thao tác trong lúc chụp, lần chụp lại và quyền sở hữu file sau bàn giao. |
| Bản nháp M7 | Home đọc summary của outbox và mở thẻ theo loại job. Luồng xếp hàng và eval ảnh online/offline được nối từ Home. | Hiển thị riêng số đang chờ xác nhận, đang chờ kết nối, đang đồng bộ và thất bại. Giữ callback của worker và đường mở thẻ; người dùng vẫn xác nhận trước khi lưu. |

Đối chiếu với implementation của Home, App, `pantryDraft`, helpers/contract parse và RPC, BottomSheet V2 và thư viện ảnh. Tủ đồ trực tiếp phân tích ảnh trong baseline. Home điều phối fallback offline và tùy chọn eval ảnh. [PRD F5–F7, F11–F12](../../PRD.md) · [Architecture §4, §7, §10](../../ARCHITECTURE.md) · [Bàn giao M7](M7_UI_V2_INTEGRATION_REPORT.md)

## 8B · Quyết định thiết kế

- **Tủ đồ.** Giữ nền ngà, minh họa màu nước, nút quét ở header và hai nhóm dùng pill xanh như Nồi của tôi. Dùng rổ rau có sẵn và ảnh nguyên liệu thật từ resolver. Ref 02 minh họa thanh tồn, Ref 03 minh họa hạn dùng và thêm tay. Mỗi dòng trong app hiển thị `Đã mua` khi có gram, cùng cửa hàng và ngày nếu có. Hiển thị đúng mục đã lưu trữ và cho khôi phục. Nút Ghi bữa ăn/Nấu Nồi nằm dưới vùng cuộn và phía trên tab bar.
- **Hóa đơn.** Thẻ có tiêu đề, nguồn và số nguyên liệu. Tên chuẩn, chữ trên hóa đơn và gram đứng theo thứ tự đọc. Dòng chưa khớp hoặc độ tin cậy thấp dùng ảnh fallback chung và nhắc kiểm tra. Nút Lưu vào Tủ đồ và Nấu Nồi neo đáy. Tên cửa hàng là nhãn chữ, với biểu tượng camera chung khi thiếu thumbnail.
- **Nhãn.** Cơ sở theo 100 g hoặc khẩu phần nằm ngay đầu form. Các số trên nhãn có thể sửa bằng bàn phím số. Thẻ nền sage biểu thị các số xem trước trên 100 g; CTA nằm ở đáy.
- **Camera và bản nháp.** Camera dùng nền tối, selector sage, hướng dẫn theo mode, nút chụp và preview. Bản nháp chờ review ưu tiên đầu banner, các số đếm còn lại xuất hiện theo trạng thái, chữ có thể xuống dòng. Các nút xử lý job lỗi xuất hiện khi hàng chờ review/đồng bộ đã hết, như ưu tiên cũ.

[Reference 02](reference-02-pots-pantry.png) · [Reference 03](reference-03-profile-supporting.png) · [Visual Spec](VISUAL_SPEC.md) · [Tài nguyên](ASSET_MANIFEST.md) · [Báo cáo hiệu năng và chuyển động](UI_PERFORMANCE_AND_MOTION_REPORT.md) · [Confirmation V2](PHASE_5_WALKTHROUGH.md) · [Nồi V2](PHASE_6_WALKTHROUGH.md)

### Ma trận bảo toàn chức năng

| Luồng | Giữ được trong triển khai | Bằng chứng |
|---|---|---|
| Tủ đồ · Dữ liệu và refresh | Hai tập active/archived cùng API và một lần tải. Chuyển tab chỉ đổi cách hiển thị. Số đếm dựa trên các dòng API trả về, với giới hạn baseline 100 đang có và 30 đã lưu trữ. Kéo làm mới, nút Tải lại, refreshTick và toast tiếp tục dùng màn hiện hành. Lỗi tải có luồng riêng với trạng thái rỗng. | Test view và callbacks, fixture T01/T02. |
| Tủ đồ · Lưu trữ, khôi phục, nháp | Cùng API archive, chọn nhiều theo ID, lọc nguyên liệu có thực phẩm hợp lệ, giữ gram đã mua và Pantry Boost trong draft. | Test active/archived, chọn, khôi phục, payload Nồi/bữa và handoff. |
| Hóa đơn · Sửa/khớp | Giữ stepper ±50 g, nhập dấu phẩy, validation, tìm 180 ms, cùng ứng viên, store, raw label và cờ học alias. Kết quả tìm cũ bị bỏ qua khi người dùng xóa truy vấn hoặc chuyển draft. | Test trực tiếp handler ở dòng đã khớp và chưa khớp, xóa, tìm thay thế, skip, retry, UUID và payload Nồi. |
| Hóa đơn · Lưu và Nấu Nồi | Giữ phần đã sửa và UUID từng dòng khi lỗi. Lưu tất cả khi hợp lệ hoặc lưu phần đã khớp qua nút xác nhận cũ. Nấu Nồi dùng các dòng đã chỉnh và mở Confirmation V2. | Test form và handoff production Pantry với adapter cục bộ. |
| Nhãn | Giữ đơn vị, tên sản phẩm/thương hiệu, khẩu phần, kcal và macro; dùng chung công thức quy đổi và RPC. Retry dùng cùng request ID và nội dung người dùng đã nhập. | Test preview, validation, payload, khóa khi lưu, retry và mở phiên mới. |
| Camera và media | Hai mode, native permission, options, nén/base64 và bàn giao file bằng cùng hàm. Dọn file khi hủy/chụp lại, dọn kết quả đến sau unmount; giữ file đã bàn giao cho màn gọi. | Test mode, URI, chống xác nhận lặp và hủy phiên. Camera thật và quyền hệ thống chờ Device QA. |
| Offline và eval | Worker/SQLite, các callback của banner, routing theo job của Home và eval ảnh opt-in giữ nguyên. Draft tổng hợp và fixture giữ điều kiện baseline. | Test banner và wiring Home, SQLite trong bộ M7, test bấm eval hai lần chỉ gửi một callback. Kết nối thật, ghi DB/Storage chờ QA. |

### Modal và điều phối

Receipt và Label giữ RN `Modal`, dùng chung lớp trình bày `PhotoReviewModal`. Camera và hai modal ảnh mở/đóng không dùng animation của app. Cách này tránh giữ đồng thời backdrop của modal ảnh trước và modal tiếp theo trong animation đóng, đồng thời đáp ứng Reduce Motion ở các modal ảnh. Thao tác Back dùng cùng handler với nút đóng. Chạm nền tối giữ thẻ mở như baseline. Thẻ xử lý bàn phím theo chiều cao Android và dùng `KeyboardAvoidingView` trên iOS. Nút xác nhận và đóng bị khóa trong lúc lưu hoặc gửi eval, và dữ liệu form được giữ khi lỗi.

Confirmation V2 tiếp tục dùng BottomSheet V2 có snapshot và `onDismissed`. Tủ đồ giữ `onModalChange(true)` từ Camera qua bước phân tích và review, rồi qua thời điểm Confirmation V2 đóng nếu tiếp tục Nấu Nồi. Test chạy các callback này và xác minh tín hiệu đóng sau `onDismissed`. App vẫn đợi tín hiệu đó trước khi chuyển tab theo nhắc bữa. Kiểm chứng JavaScript và kiểm tra điểm nối trong code chưa thay thế việc thử lifecycle của cửa sổ native, bàn phím và notification trên điện thoại.

## Prototype DEV

**Cá nhân → Kiểm tra kết nối → Prototype UI V2 → Mục 13. Tủ đồ & giao diện hỗ trợ V2**

| Nhóm | Ca cục bộ |
|---|---|
| T01–T02 | Tủ đồ · Có dữ liệu, tên dài, nhiều cửa hàng, chọn nhiều, Bỏ chọn, lưu trữ và khôi phục. Các nút Trống, Lưu trữ, Lỗi tải, Tải lại đi qua trạng thái loading. |
| T03–T05 | Giao diện hỗ trợ · Hóa đơn nhiều dòng hoặc có dòng chưa khớp. Đổi cửa hàng, sửa gram, chọn ứng viên, tìm `cà chua`, xóa dòng, kiểm tra chỉ báo alias, lưu phần đã khớp hoặc Nấu Nồi. Lỗi lần đầu và thành công khi retry được mô phỏng theo thao tác. |
| T06–T07 | Chọn nhãn theo 100 g hoặc khẩu phần. Xóa khối lượng khẩu phần và sửa số để kiểm tra validation/quy đổi. Lưu món riêng, lỗi lần đầu, rồi retry giữ form. |
| T08 | Mở Máy ảnh và quyền mô phỏng. Cho phép mô phỏng, đổi mode, chụp và chụp lại trên khung mẫu. |
| T09–T10 | Dùng nút Quét hóa đơn của Tủ đồ hoặc màn Camera mô phỏng để mở Receipt/Label. Chọn nguyên liệu tạo bản nháp bữa/Nồi, hoặc Nấu Nồi từ hóa đơn. Banner dùng số cục bộ để mô phỏng review, queued, syncing, failed, retry/xóa. Có thể đổi loại nháp hóa đơn, nhãn, bữa ăn để thử routing. |

Fixture sử dụng UI production và callback trong bộ nhớ. Các đường xử lý ảnh, quyền, AI/API, DB và eval thật nằm ngoài fixture. Prototype có ảnh xem trước minh họa từ tài nguyên sẵn có.

## 8C · Kiểm chứng tự động trước tinh chỉnh QA8

| Kiểm tra | Kết quả |
|---|---|
| `npm run sync:check` | Đạt. 7 tệp ở 2 đích. |
| `npm run typecheck` | Đạt cho shared và mobile. |
| `deno check --frozen parse/index.ts match/index.ts` | Đạt trong `supabase/functions`. |
| `npm run test:shared` | 36/36 đạt. |
| `node --test apps/mobile/tests/*.test.mjs` | 91/91 đạt, gồm 14 test Phase 8. |
| `./.venv/Scripts/python -m unittest discover -s tests` | 19/19 đạt trong `tools`. |
| **Tổng** | **146/146 đạt**, gồm toàn bộ 132 test baseline. |
| Lint và Git | `deno lint --no-config` đạt trên 11 tệp mã và test. `git diff --check` đạt. |
| Metro Android Export | Đạt với cấu hình public mô phỏng, `EXPO_NO_DOTENV=1`. Chi tiết bundle bên dưới. |

### Tính toàn vẹn kỹ thuật

- 98 thực phẩm, CSV khớp checkpoint Phase 7 và `d084fc2` sau chuẩn hóa CRLF.
- SHA-256 so theo từng đường dẫn với Phase 7 và Phase 5 `02ac1f4`. Danh mục 58 ảnh nguồn có SHA-256 `a172b8ca8fc0284793376a87f0427e950824578f18680d1c7e136031cc874ab2`. Danh mục 82 PNG runtime có SHA-256 `ce733d1965abcca45ef1599be3b0893b6880a2a61d23ed09d3ee8eea428dd712`.
- **Android bundle:** 975 module. `index-7d243866e82f181b6d28538286dc6b3a.hbc`, 3.370.458 byte, SHA-256 `17e745262db0140e8096ba1ccf6fc61d1ea9927d65f570754a864af94c33ead0`. Trong `apps/mobile/.expo/phase8-verified`, 82/82 PNG từ `metadata.json` khớp SHA-256 runtime, gồm cả số lần xuất hiện của mỗi hash.
- Lockfile, cấu hình native, tài nguyên, global resolver, code backend, contracts, API, worker/SQLite, eval upload, notification và audio giữ nguyên. Export nằm trong vùng `.expo` được Git bỏ qua.

### Tệp thay đổi

| Tệp | Vai trò |
|---|---|
| `apps/mobile/src/screens/PantryScreen.tsx`, `apps/mobile/src/components/PantryContent.tsx`, `apps/mobile/src/lib/pantryPresentation.ts` | Màn Tủ đồ, danh sách, chọn/lưu trữ/khôi phục, tải, toast và mô tả khối lượng mua. |
| `apps/mobile/src/components/ReceiptConfirmCard.tsx`, `LabelConfirmCard.tsx`, `PhotoReviewModal.tsx` | Form review ảnh, nguồn, dữ liệu đọc từ ảnh, hành động đáy và khóa thao tác. |
| `apps/mobile/src/screens/CameraCaptureModal.tsx`, `apps/mobile/src/components/PendingDraftsBanner.tsx` | Camera hai chế độ và trạng thái bản nháp M7. |
| `apps/mobile/src/screens/DesignSystemPreviewScreen.tsx`, `PantryPreview.tsx` | Mục 13 với fixture cục bộ. |
| `apps/mobile/tests/phase8Ui.test.mjs` | Regression tests chạy handler production với các cổng I/O mô phỏng. |
| `docs/design/v2/PHASE_8_WALKTHROUGH.md`, `LANG_CODEX_HANDOFF.md` | Hồ sơ triển khai và bàn giao. |

### Giới hạn đã quan sát

- Luồng quét từ Tủ đồ dùng parse trực tiếp của baseline. Các ca lưu hàng đợi khi offline và nút eval ảnh dùng điểm vào **Hôm nay** như trước. Nếu cần đưa offline/eval vào điểm quét trực tiếp của Tủ đồ, đó là thay đổi tích hợp riêng.
- Kết quả test dùng callback cục bộ, fixture và kiểm tra wiring. Chưa xác nhận layout 360–430dp, TalkBack, quyền, native Back, độ trễ hay FPS/RAM trên thiết bị. Sổ LANG-KI-001 đến LANG-KI-008 vẫn ở trạng thái cũ. [Known Issues](problems/KNOWN_ISSUES.md)

## Checklist phạm vi trên Samsung Galaxy S23 FE

APK dev hiện có chạy với `npx expo start --dev-client` trong `apps/mobile`. Chủ dự án chọn ADB Wi-Fi và báo cáo bằng chứng để nghiệm thu phạm vi đã chạy. Các ca dùng API thật hoặc ghi dữ liệu cần tài khoản thử trong Final QA Phase 9.

1. **Tủ đồ · Prototype và Device QA.** Xem ảnh 48dp, tên dài, cửa hàng, ngày, “Đã mua”, số lượng và hai tab. Chọn nhiều, Bỏ chọn, lưu trữ rồi khôi phục. Thử kéo làm mới và lỗi tải.
2. **Camera · Device QA và API thật.** Mở từ Hôm nay và Tủ đồ, kiểm tra mode mặc định, đổi Hóa đơn/Tem cân và Nhãn, thử quyền, đèn, chụp lại và preview. Xác nhận cả hai loại mở đúng thẻ.
3. **Hóa đơn · Prototype và ghi DB trên tài khoản thử.** Sửa gram, store và ứng viên. Thử bỏ qua dòng chưa khớp; lưu vào Tủ đồ rồi đối chiếu danh sách; kiểm tra Nấu Nồi giữ gram đã chỉnh và quét lại dòng đã học alias.
4. **Nhãn · Prototype và ghi DB trên tài khoản thử.** Đổi cơ sở theo khẩu phần và 100 g, so lại bản quy đổi với nhãn thật. Lưu món riêng và kiểm tra Ăn lại 1 chạm.
5. **Tủ đồ → Nồi → Bữa ăn · Device QA và ghi DB.** Chọn nguyên liệu, đối chiếu nháp Nồi và nháp bữa. Xác nhận rồi kiểm tra số dòng và dữ liệu đích.
6. **Offline → reconnect → review · Device QA và API thật.** Chụp từ Hôm nay ở chế độ máy bay, kết nối lại và kiểm tra đúng loại bản nháp. Kiểm tra cả chờ kết nối, syncing và retry/xóa mục thất bại. Chỉ xác nhận mới ghi dữ liệu.
7. **Lỗi ghi và retry · Prototype rồi tài khoản thử.** Đổi tên hoặc gram trước khi gây lỗi. Kiểm tra form còn nguyên và DB chỉ có một lần ghi thành công sau retry.
8. **Modal, bàn phím và chuyển động · Device QA.** Thử cỡ chữ lớn, TalkBack, danh sách dài, Back, keyboard và Reduce Motion. Kiểm tra camera → thẻ ảnh → Confirmation hiển thị từng cửa sổ, nhắc bữa giữa lúc mở/đóng, và đổi tài khoản khi còn job/draft.
9. **Eval và quyền riêng tư · Device QA, upload thật nếu chủ dự án chủ động chọn.** Kiểm tra không có upload khi xem/lưu/hủy thông thường. Dùng media thử đã đồng ý chia sẻ nếu kiểm tra nút Đưa vào bộ eval, trạng thái gửi và bấm lặp.

Các kết quả dưới đây là bằng chứng nghiệm thu cho checkpoint Phase 8.

## 8D · Tinh chỉnh và kiểm thử lại trên S23 FE

Ngày 08/12/2026, kiểm thử qua ADB Wi-Fi trên Galaxy S23 FE SM-S711B, Android 16 SDK 36, 1080 × 2340 px, 450 dpi và font scale 1,0. Metro phục vụ `apps/mobile` từ workspace LANG, trên checkpoint `621416926584ebf436c5004efada2421ed9db01d`.

| Phát hiện | Thay đổi và bằng chứng |
|---|---|
| QA8-01 · Ảnh cà chua | Tủ đồ và hóa đơn chọn minh họa từ phần tên nguyên liệu đã biết, giữ tên dài trên thẻ. Có fallback cho hình món Nồi và trường hợp ảnh cà chua sống không phù hợp trạng thái chín. So khớp vùng ảnh theo XML xác nhận ảnh mẫu trước là `pot_canh_rau`, sau là `ing_tomato` ở T01a và T02a. |
| QA8-02 · Thanh đa chọn | Chỉ wrapper Tủ đồ Prototype thêm khoảng đệm dưới. T01b đo đáy hai nút tại y=2273 px, trên mép vùng cử chỉ y=2298 px, và xác nhận cuộn vẫn giữ lựa chọn. S02 xác nhận hai nút production đủ vùng chạm và nằm trên cả tab bar lẫn vùng cử chỉ. |
| QA8-03 · Safe area Camera | Camera production và Prototype dùng chung top inset Android. T04a đóng bằng tâm nút ở cả hai mode trên màn chụp và preview. S01a/S01b lần lượt thử Camera thật từ Tủ đồ và Hôm nay ở cả hai mode với quyền đã cấp. Ảnh bằng chứng production chỉ lấy phần thanh điều khiển phía trên kính ngắm. |
| QA8-04 · Spinner | Receipt lấy loại thao tác bận từ nơi thực hiện thao tác. T06b xác nhận spinner trên từng nút Nấu Nồi luôn và Lưu vào Tủ đồ, Back khi bận giữ thẻ và cả hai tác vụ giữ 205 g sau lỗi mô phỏng. Retry chuyển đúng sang thẻ Nồi hoặc hoàn tất bản lưu giả lập. |
| QA8-05 · Back và IME | `PhotoReviewModal` ưu tiên đóng bàn phím. T06c đổi 305 thành 222,5 g và T06d đổi 110 thành 125,5 kcal. Trong cả hai ca, Back đầu làm IME ẩn theo InsetsSource, giữ thẻ và giá trị theo XML. Back thứ hai đóng thẻ. T02a kiểm tra nút X. |

### Kết quả thiết bị

- Lần đầu ghi nhận 15 PASS, 2 FAIL, 5 BLOCKED và 1 NOT RUN. Targeted đạt 12/12 sau khi đối chiếu lại trạng thái IME, cử chỉ cuộn trong danh sách và thời điểm chụp spinner của runner.
- Lượt hồi quy đầy đủ đạt 17/17, gồm T00 và toàn bộ T01a–T06d, với 67 PNG. Bốn ca smoke chỉ đọc S01, S01a, S01b và S02 đều đạt. Kết quả tổng hợp là **21 PASS, 0 FAIL, 5 BLOCKED và 1 NOT RUN**.
- Crash buffer AndroidRuntime đã lọc theo PID hiện hành ghi 0 dòng sau targeted và sau full regression. Phép kiểm tra chỉ bao phủ PID tại thời điểm lấy log.
- Báo cáo HTML, JSON tổng hợp, runner, PNG, XML và log được lưu ngoài Git tại `C:/Users/DINH BAO/.codex/visualizations/2026/12/08/01a25485-c6f5-7b20-a017-7d308cf62fb9/phase8-retest`. `index.html` trình bày ảnh trước/sau và từng bước xác nhận. Mã runner nằm trong `runner/`.

### Kiểm tra mã và tài nguyên

- 151/151 test đạt, gồm 36 shared, 96 mobile và 19 Python. Bảo toàn 146 test trước tinh chỉnh và thêm năm ca hồi quy mobile.
- `npm run sync:check`, `npm run typecheck`, `deno check --frozen parse/index.ts match/index.ts`, lint, `git diff --check` và Metro Android Export đạt.
- Đối chiếu 98 dòng thực phẩm trong CSV, 58/58 PNG nguồn và 82/82 PNG runtime theo SHA-256. Cả 82 PNG trong Android export khớp runtime. Các đường dẫn khóa cho backend, contracts, cấu hình native và lockfile khớp checkpoint.

### Phạm vi các ca live

S01 kiểm tra đọc Tủ đồ và mở Camera. S01a và S01b ghi kết quả đóng Camera riêng theo điểm vào. Preview Camera thật thuộc phạm vi cần mẫu ảnh và thao tác chụp trong Final QA Phase 9. L01–L05 giữ `BLOCKED` và L06 giữ `NOT RUN`. Chốt tài khoản thử, mẫu hóa đơn và nhãn, đường khôi phục ADB/Metro cho offline và opt-in eval trong cùng đợt Final QA.
