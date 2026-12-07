# LẠNG · Phase 7 — Cá nhân

**Phase 7 — CLOSED — Owner Accepted.**

07/12/2026 · Nhánh `feature/ui-ux-redesign-v2`, workspace `D:\code\AI\LANG`.

## Phase 7A · Baseline và bảo toàn chức năng

Phase 6 đã được chủ dự án nghiệm thu trực tiếp trên Samsung Galaxy S23 FE. Checkpoint `16121d8653c9818ea8ff18586c8c69e8b13c7d39` đã được push và xác minh trên GitHub trước khi triển khai Phase 7. Bản kỹ thuật v1 vẫn ở `d084fc2`. [Nghiệm thu Phase 6](PHASE_6_WALKTHROUGH.md)

| Luồng baseline | Giao diện V2 và hành vi giữ lại |
|---|---|
| Tên hiển thị hoặc email · Lưu hồ sơ lần đầu | Thẻ tài khoản dùng dữ liệu thật và avatar thiên nhiên 56dp. Tên, giới tính và năm sinh tiếp tục chỉnh ở sheet Thông tin cơ thể. Hồ sơ chưa có vẫn có nút Lưu hồ sơ với quy tắc khởi tạo cũ. |
| Cân nặng, chiều cao | Thẻ Chỉ số cơ thể và nút Cập nhật mở cùng luồng lưu. Thêm BMI trình bày bằng `calcBmi` của V2. Giá trị thiếu hiển thị —. |
| Hướng mục tiêu, mức vận động | Hai hàng Cài đặt mở các lựa chọn hiện hành. Chọn và lưu trong một thao tác. |
| Kcal và macro tự động/thủ công | Thẻ Mục tiêu dinh dưỡng, nút Sửa và công tắc Tự chỉnh. Giữ Mifflin–St Jeor, dữ liệu ghi đè, giới hạn tuổi và payload theo baseline. |
| Cỡ bát cơm và dầu | Cơm 150/180/220 g, dầu 5/10/15 g, chạm preset để lưu. Hai sheet Tự nhập giữ validation 50–600 g và 0–100 g, cách làm tròn cơm và số thập phân của dầu. |
| Kiểm tra kết nối, Prototype, đăng xuất | Hai hàng cuối Cá nhân dùng callback và hàm đăng xuất hiện hành. Prototype giữ lối vào qua Kiểm tra kết nối và điều kiện DEV. |
| Nhắc bữa ăn M7 | Giữ công tắc, các giờ hiện hành, chạm giờ để chỉnh, nút Chỉnh giờ, Nhắc thử sau 2 phút, phản hồi từ chối quyền và khôi phục các giờ đã lưu khi bật lại. |
| Xử lý modal và nhắc bữa | Một sheet sở hữu draft từ lúc mở đến lúc đóng hoàn tất. App tiếp tục giữ thông báo đang chờ và focus thanh nhập Hôm nay sau khi nhận `onModalChange(false)`. |

Các điểm tích hợp đã đối chiếu gồm `fetchUserProfile`, `upsertUserProfile`, Profile contract, hàm mục tiêu shared, lớp nhắc bữa Android và xử lý notification response tại `App.tsx`. [PRD](../../PRD.md) · [Architecture](../../ARCHITECTURE.md) · [M7 + UI V2](M7_UI_V2_INTEGRATION_REPORT.md)

## Phase 7B · Giao diện và trình chỉnh sửa

- [Reference 03](reference-03-profile-supporting.png) là nguồn bố cục cho thẻ tài khoản, hàng ba chỉ số cơ thể và thẻ mục tiêu. D04 dùng BMI số thuần, ít chữ và dữ liệu thật. Mục Lịch sử & thống kê, nút cài đặt ở header và luồng tải avatar trong thiết kế minh họa chưa có đích tương ứng trong Profile baseline. Các mục này được bỏ khỏi bản triển khai.
- Dùng Warm Ivory, Forest Green, Soft Sage và typography V2. Cơm và dầu dùng ảnh sẵn trong registry, avatar dùng nguồn tĩnh và các ảnh tải với `fadeDuration={0}`. Các giá trị có đơn vị, các ô chỉ số chuyển sang xếp dọc khi tỷ lệ chiều rộng trên cỡ chữ thấp. Cài đặt và hành động có nhãn truy cập, vùng chạm 44dp trở lên và safe area của App.
- Kcal/ngày lấy từ hồ sơ. Ba thanh macro dùng tỷ trọng năng lượng theo mục tiêu 4–4–9 với nhãn riêng. BMI dùng cân nặng và chiều cao thực. Mặc định cũ vẫn dùng trong bản nháp chỉnh sửa và khởi tạo hồ sơ, còn thẻ tổng quan hiển thị — nếu hồ sơ chưa có giá trị.
- Cả bảy trình chỉnh sửa dùng `BottomSheetModal` V2 với thân cuộn, nút lưu neo đáy cho form, lỗi nội tuyến và khóa thao tác khi đang lưu. Draft được khởi tạo khi mở, giữ qua lỗi và animation đóng, sau đó mới giải phóng ở `onDismissed`. Sheet dùng Back, backdrop, xử lý bàn phím và Reduce Motion sẵn có của V2.
- Luồng quyền và lịch nhắc gọi các hàm M7 hiện hành theo thứ tự cũ. Khi tắt, giữ giờ gần nhất, ghi mảng rỗng rồi hủy lịch. Bật lại lấy giờ gần nhất và kiểm tra quyền bằng luồng sẵn có. Khi sửa giờ, kiểm tra quyền/lập lịch rồi lưu giờ vào hồ sơ. Phản hồi từ chối hoặc lỗi xuất hiện trong đúng thẻ hoặc sheet.

### Prototype DEV

**Cá nhân → Kiểm tra kết nối → Prototype UI V2 → Mục 12. Cá nhân V2**

| Ca | Thao tác |
|---|---|
| Hồ sơ đầy đủ | Xem thẻ chỉ số và macro, mở Cập nhật, Sửa, Vận động hoặc Hướng mục tiêu. Thử một trường sai và lưu hợp lệ. Lần lưu hợp lệ đầu báo lỗi mô phỏng sau khi loading. Thử lại và đối chiếu bản nháp. |
| Hồ sơ chưa có dữ liệu | Xem email và giá trị —. Mở form rồi hủy, sau đó thử Lưu hồ sơ để xem hồ sơ vừa khởi tạo. |
| Email dài · Nhắc bữa đang tắt | Kiểm tra email và BMI thiếu cân nặng. Thử bật nhắc, chỉnh giờ và nhắc thử khi quyền bị từ chối. Chuyển quyền mô phỏng sang cấp, thử lại và kiểm tra tắt/bật để khôi phục giờ. |
| Khẩu phần | Thử preset cơm/dầu, Tự nhập và sửa giá trị đã lưu. Các thao tác dùng bộ nhớ cục bộ và đúng component production. |

## Phase 7C · Kiểm chứng tự động

| Kiểm tra | Kết quả |
|---|---|
| `npm run sync:check` | Đạt. 7 tệp đồng bộ ở 2 đích. |
| `npm run typecheck` | Đạt cho shared và mobile. |
| `deno check --frozen parse/index.ts match/index.ts` | Đạt trong `supabase/functions`. |
| `npm run test:shared` | 36/36 đạt. |
| `node --test apps/mobile/tests/*.test.mjs` | 77/77 đạt, gồm 13 test Profile V2. |
| `./.venv/Scripts/python -m unittest discover -s tests` | 19/19 đạt trong `tools`. |
| Tổng | **132/132**, gồm toàn bộ 119 test baseline. |
| Lint | `deno lint --no-config` đạt trên 8 tệp code và test Phase 7. |
| Metro Android Export | Đạt với cấu hình public mô phỏng và `EXPO_NO_DOTENV=1`. 971 module, 82/82 PNG đóng gói có SHA-256 khớp runtime, đọc từ `metadata.json`. Bundle Hermes `index-b9afa1aab995ccf20e6472ae492c2471.hbc`, 3.353.437 byte, tại `apps/mobile/.expo/phase7-verified`. |
| Tính toàn vẹn | 98 thực phẩm giống baseline kỹ thuật. So SHA-256 từng đường dẫn, 58/58 ảnh nguồn và 82/82 PNG runtime khớp các checkpoint `16121d8`, `3bbcd85` và `02ac1f4`. |
| Phạm vi | `git diff --check` đạt. Lockfile, cấu hình native, App routing, notification module, backend, shared contracts, dữ liệu và tài nguyên giữ nguyên. |

Các test Profile chạy phần trình bày, validation, payload, chuỗi callback nhắc bữa qua adapter mô phỏng và mô hình vòng đời của sheet. Kiểm tra wiring xác nhận đường truyền callback tới Profile, App và Prototype. Kết quả theo nhóm trên thiết bị được ghi ở mục nghiệm thu.

SHA-256 bundle Android là `8f701b6b1718430cb3ce5a1fe69bb5344870bc79071304d0715e29e71748a1e3`. SHA-256 danh mục theo từng đường dẫn là `a172b8ca8fc0284793376a87f0427e950824578f18680d1c7e136031cc874ab2` cho ảnh nguồn và `ce733d1965abcca45ef1599be3b0893b6880a2a61d23ed09d3ee8eea428dd712` cho PNG runtime.

### Tệp thay đổi

| Tệp | Nội dung |
|---|---|
| `apps/mobile/src/screens/ProfileScreen.tsx` | Bố cục màn Cá nhân, kết nối API và callback sẵn có, khóa thao tác và điều phối lifecycle. |
| `apps/mobile/src/components/ProfileCards.tsx` | Thẻ tài khoản, chỉ số, mục tiêu, khẩu phần, cài đặt và nhắc bữa. |
| `apps/mobile/src/components/ProfileEditors.tsx` | Form và lựa chọn theo BottomSheet V2. |
| `apps/mobile/src/lib/profilePresentation.ts`, `profileUiFlow.ts` | Trình bày, validation, ánh xạ payload và tích hợp callback với sheet và M7. |
| `apps/mobile/src/screens/DesignSystemPreviewScreen.tsx`, `ProfilePreview.tsx` | Mục 12 cùng ba fixture cục bộ. |
| `apps/mobile/tests/profileV2.test.mjs` | Regression test cho màn Cá nhân. |
| `docs/design/v2/PHASE_7_WALKTHROUGH.md`, `LANG_CODEX_HANDOFF.md` | Hồ sơ triển khai, xác minh và trạng thái bàn giao. |

## Nghiệm thu của chủ dự án · 07/12/2026

Chủ dự án trực tiếp kiểm thử trên Samsung Galaxy S23 FE và xác nhận đóng Phase 7.

| Nhóm | Kết quả |
|---|---|
| T01 · Giao diện tổng thể | PASS |
| T02 · Chỉnh sửa hồ sơ | PASS |
| T03 · Mục tiêu dinh dưỡng | PASS |
| T04 · Khẩu phần quen thuộc | PASS |
| T05 · Nhắc bữa ăn | PASS trên điện thoại |
| T06 · Bottom Sheet và trường hợp đặc biệt | PASS |

132/132 kiểm thử tự động đạt. Bảy trình chỉnh sửa BottomSheet V2, các luồng M7, đối chiếu Reference 03 và tính toàn vẹn tài nguyên được ghi ở các mục trên.

## Ca QA chi tiết chưa có xác nhận riêng · Samsung Galaxy S23 FE

1. Mở APK dev hiện có qua `npx expo start --dev-client` trong `apps/mobile`. Vào Prototype mục 12. So với Reference 03 và kiểm tra 360–430dp, chữ lớn, TalkBack, email dài, giá trị số, trạng thái thiếu dữ liệu và khu vực chạm.
2. Mở Cập nhật, Sửa và hai sheet Tự nhập. Thử bàn phím, cuộn đến từng trường, Hủy/Back/chạm nền, lưu lỗi rồi thử lại. Kiểm tra Reduce Motion và thử bấm nhanh trong lúc đang lưu.
3. Dùng tài khoản thử ở môi trường dev để đối chiếu hồ sơ đã lưu, tự động/thủ công và ảnh hưởng lên tổng ngày. Kiểm tra cả hai mục Vận động và Hướng mục tiêu, preset, tùy chỉnh, Kiểm tra kết nối và Đăng xuất.
4. Mô phỏng quyền trong Prototype trước. Khi kiểm thử trực tiếp, chọn tài khoản thử và tự bật/tắt, chỉnh giờ, kiểm tra từ chối quyền, khôi phục giờ và nhắc thử. Chạm thông báo trong lúc một sheet vẫn mở. Hôm nay chỉ focus thanh nhập sau khi sheet đã đóng. Khôi phục cài đặt thử sau khi xong.

Các bước chi tiết ở trên là hồ sơ truy vết. Xác nhận theo nhóm chưa xác nhận riêng từng ca quyền hệ thống, ghi dữ liệu thật, điều phối thông báo khi sheet đang mở hoặc benchmark.
