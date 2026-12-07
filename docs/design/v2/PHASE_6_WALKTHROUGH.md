# LẠNG · Phase 6 — Nồi của tôi

**Phase 6 — CLOSED — Owner Accepted.**

07/12/2026 · Chủ dự án trực tiếp kiểm thử trên Samsung Galaxy S23 FE và chấp nhận giao diện, trải nghiệm Nồi của tôi.

## Baseline và audit

Workspace duy nhất tại `D:\code\AI\LANG`, nhánh `feature/ui-ux-redesign-v2`. Working tree sạch tại `3bbcd85292bf9d01c6f6d55aec6540bdeda54a22` khi bắt đầu. Nhánh feature trên `origin` khớp HEAD. Merge `ce9a760e40f4f3460f20d946dc054f43fa7d6a68` thuộc lịch sử của HEAD. `main` và đích của tag `v1.0.0` khớp `d084fc2` cả local và origin. Phase 5 và M7 + UI/UX V2 Integration đã được chủ dự án nghiệm thu. Baseline kiểm thử gồm 36 shared, 54 mobile và 19 Python, tổng 109.

| Khu vực | Trước Phase 6 | Thay đổi và regression cần tránh |
|---|---|---|
| Danh sách Nồi | `fetchUserPots` lấy hai nhóm. Đã hết nằm dưới mục thu gọn. | Bộ chọn hai nhóm dùng cùng dữ liệu đã tải. Giữ kéo làm mới, refreshTick, tải im lặng và toast. Tách lỗi tải khỏi trạng thái rỗng. |
| Thẻ Nồi | Tên một dòng, phần trăm còn lại, dữ liệu cả Nồi, chi tiết nguyên liệu và các nút thao tác. | Thẻ V2 hiển thị tên nhiều dòng, ảnh Nồi, thanh tiến độ, tổng kcal, kcal/phần và macro. Giữ khả năng thu gọn, dấu dầu gợi ý, các callback và trạng thái đang cập nhật. |
| Cân chín | Ô nhập nội tuyến dùng decimal-pad. Lưu số dương hoặc xóa bằng giá trị trống. | Sheet có nội dung cuộn và nút Lưu/Hủy neo đáy. Giữ validation, số thập phân và nội dung nhập khi API trả lỗi. |
| Ăn từ Nồi | Modal chọn tỷ lệ hoặc gram chín, xem dinh dưỡng bằng hàm shared và lưu qua `commitMealRpc`. | Sheet V2 giữ cách chọn và payload. Hiển thị lỗi trong sheet. Giữ dữ liệu Nồi và lựa chọn trong animation đóng. |
| Tích hợp M7 | App nhận `onModalChange` để chờ modal trước khi chuyển sang Home theo nhắc bữa. | Pots báo mở trong suốt thời gian hiển thị và đóng sheet. Hai sheet dùng cùng một trạng thái mở và chỉ giải phóng sau `onDismissed`. |

Nút Forest Green đặt bên phải tiêu đề, bộ chọn nhóm chiếm chiều ngang và ảnh màu nước 58dp nằm bên trái tên Nồi. Thanh 8dp và pill trạng thái ở hàng riêng. Các nút đặt trực tiếp trên thẻ và có thể xuống hàng. Lượng còn được tính bằng tỷ lệ từ shared trước khi định dạng phần trăm hoặc số phần. Kcal/phần dựa trên số suất dự kiến. [Reference 02](reference-02-pots-pantry.png) · [Visual Spec §4.4](VISUAL_SPEC.md#44-pots--nồi-của-tôi-reference-02)

Dùng `FoodIllustration` với tên Nồi thật và `isPot`. Resolver và registry sẵn có chọn năm ảnh Nồi và `fallback_pot_clay`, giữ nguồn ảnh tĩnh cùng `fadeDuration={0}`. Chi tiết nguyên liệu được trình bày thành danh sách chữ gọn. Nút và khoảng cách dùng token V2, màn hình kế thừa safe area từ App.

Hai sheet dùng `BottomSheetModal` V2 với phần thân cuộn và nút neo đáy để dùng được với bàn phím. Cân chín dùng cùng vòng đời đóng như chọn phần ăn để luồng nhắc bữa đợi cả hai. Khi chọn lưu, khóa thao tác, đóng bàn phím và đưa lỗi trả về ngay cạnh nút lưu. Hộp nhập cân chín nạp lại số thập phân đã lưu. Nút đóng, chạm nền và Back dùng cơ chế của sheet khi rảnh. Reduce Motion và tương tác với bàn phím trên thiết bị chờ nghiệm thu.

## Ma trận bảo toàn chức năng

| Hành vi | Bảo toàn và bằng chứng |
|---|---|
| Tải danh sách, active/finished | Cùng API, thứ tự và giới hạn trả về (20 đang có, 10 đã hết). Chuyển nhóm chỉ đổi tab. Test kiểm chứng số lượng theo dữ liệu, trạng thái rỗng, tải và lỗi. |
| Refresh, refreshTick, toast | Cùng kéo cập nhật và tải im lặng sau thao tác. Lỗi tải có nút Tải lại. Kết quả tải cũ bị bỏ qua khi một lần lưu đã cập nhật danh sách. |
| Phần còn lại và chỉ số | Cùng `calcPotRemainingFraction` và số đo từ Nồi. Test bao phủ suất dự kiến, phần còn, kcal/phần, số liệu thiếu hoặc lỗi, khối lượng sống/chín và Nồi đã hết. |
| Mở nguyên liệu | Lưu trạng thái mở theo ID kể cả khi cuộn ra khỏi vùng hiển thị. Giữ tên, gram, kcal và dấu dầu gợi ý. |
| Cân chín | Cùng `updatePotCookedGrams(pot.id, grams)`, hoặc gửi `null` khi để trống. Test đầu vào có dấu phẩy, giá trị rỗng và không hợp lệ. Prototype mô phỏng chờ, lỗi và thử lại. |
| Ăn theo tỷ lệ hoặc gram | Giữ mặc định 1 suất hoặc 1/3, các chip với quy tắc tránh trùng suất, chip phần còn theo ngưỡng cũ, stepper ±5 điểm phần trăm và ±50 g, chip 150/200/250/300 g và nhập trực tiếp. Dinh dưỡng lấy từ `calcPotPortionNutrition`. Test đối chiếu phần ăn, kcal, đủ ba macro và toàn bộ đối số ghi bữa. |
| Ghi nhật ký | `commitMealRpc` nhận cùng dữ liệu. Thành công cập nhật Home qua callback cũ và tải lại Nồi. Prototype mô phỏng lỗi lần đầu để kiểm tra lựa chọn còn nguyên khi thử lại. |
| Đã hết và mở lại | Cùng `markPotFinished` với trạng thái tương ứng. Dùng dữ liệu API để chuyển Nồi và cập nhật số lượng. Nồi đã hết hiện 0 phần còn. Mở lại dùng tỷ lệ đã ghi. |
| Thêm nồi | Nút gọi `onGoToHome`. Luồng tạo Nồi ở Hôm nay giữ thao tác xác nhận hiện hành. |
| Modal và notification | Snapshot và lựa chọn tồn tại đến `onDismissed`. Test mô hình vòng đời cùng bộ quản lý animation V2 kiểm chứng sheet thứ hai không thể mở trong lúc đóng. Back, bàn phím và timing với notification thật chờ kiểm tra S23 FE. |

**Quan sát ngoài phạm vi.** Lớp tính khẩu phần và RPC hiện hành có thể chấp nhận phần ăn lớn hơn lượng còn lại. `calcPotPortionNutrition` chỉ kiểm tra tỷ lệ dương hữu hạn và `commit_meal` cộng dồn tỷ lệ đã ăn. Thanh còn lại dùng mức 0 của hàm shared khi tỷ lệ đã ăn ≥ 1. Phase 6 giữ quy tắc đó theo phạm vi yêu cầu.

## Prototype DEV

Mở **Cá nhân → Kiểm tra kết nối → Prototype UI V2 → Mục 11. Nồi của tôi V2**. Ba nút sử dụng màn hình và component production, với dữ liệu và các thao tác mô phỏng trong bộ nhớ.

| Ca | Nơi kiểm tra |
|---|---|
| T01 | Thịt kho trứng có 6 suất dự kiến và tỷ lệ còn lại. |
| T02 | Cá kho tộ có 900 g chín. Mở sheet để chuyển giữa gram và tỷ lệ. |
| T03 | Canh rau ngót thiếu số suất và gram chín. Nồi nhà mình dùng ảnh fallback. |
| T04 | Canh chua cá gần hết, tên dài và bảy dòng nguyên liệu, có dầu gợi ý. |
| T05 | Rau xào trong Đã hết. Mở lại kiểm chứng số lượng và chuyển nhóm. |
| T06 | **Hai danh sách rỗng** và **Tải lần đầu, lỗi và tải lại**. Chờ loading, thấy lỗi rồi Tải lại để về trạng thái rỗng. |
| T07 | Mở Cân chín. Thử 0, Hủy, rồi lưu `900,5`. Lần lưu hợp lệ đầu tiên báo lỗi mô phỏng và lần kế tiếp thành công. Mở lại và xóa số gram bằng đầu vào trống. |
| T08 | Ăn từ Cá kho tộ. Xem lại kcal/macro phần ăn, thay lựa chọn, lưu và thử lại sau lỗi mô phỏng đầu tiên. |

## Kiểm chứng tự động

| Kiểm tra | Kết quả |
|---|---|
| `npm run sync:check` | Đạt. 7 tệp đồng bộ ở 2 đích. |
| `npm run typecheck` | Đạt cả shared và app. |
| `deno check --frozen parse/index.ts match/index.ts` | Đạt trong `supabase/functions`. |
| `npm run test:shared` | 36/36 đạt. |
| `node --test apps/mobile/tests/*.test.mjs` | 64/64 đạt, gồm 10 test Pots V2. |
| `./.venv/Scripts/python -m unittest discover -s tests` | 19/19 đạt khi chạy ở `tools` bằng venv của repo. |
| Tổng | **119/119** đạt, gồm toàn bộ 109 test baseline. |
| Lint | `deno lint --no-config` đạt trên 9 tệp mã/test Phase 6. Mobile hiện chưa thiết lập ESLint. |
| Metro Android | Expo CLI local xuất Android thành công với `EXPO_NO_DOTENV=1` và cấu hình public mô phỏng. Bundle Hermes `index-1d3e430f1b90d72f68ba76c13c0e8cb4.hbc`, 3.341.748 byte, trong `apps/mobile/.expo/phase6-final`. SHA-256 `721ffe43cabdd8b4e51d502be68acf7a4364c084595f39bc2774875eb1e7812b`. |
| Bộ thực phẩm | 98 bản ghi. Blob giống `d084fc2`, nội dung trên Windows khớp sau chuẩn hóa CRLF thành LF. |
| Ảnh nguồn | SHA-256 khớp từng đường dẫn 58/58 so với `3bbcd85` và `02ac1f4`. |
| Runtime | SHA-256 khớp từng đường dẫn 82/82 với cả hai checkpoint. |
| Ảnh đóng gói | 82/82 PNG Android khớp SHA-256 với thư mục runtime, kể cả số lần xuất hiện của từng hash. Đọc đường dẫn từ `metadata.json`. |
| Phạm vi và Git | `git diff --check` đạt. Lockfile, cấu hình native, API, shared, dữ liệu và asset giữ nguyên. Index trống, HEAD ở `3bbcd85`. |

SHA-256 danh mục nguồn là `a172b8ca8fc0284793376a87f0427e950824578f18680d1c7e136031cc874ab2`. Danh mục runtime là `ce733d1965abcca45ef1599be3b0893b6880a2a61d23ed09d3ee8eea428dd712`. Mỗi danh mục băm từ các dòng `đường dẫn<TAB>sha256<LF>`, sắp xếp theo đường dẫn.

### Tệp thay đổi

- `apps/mobile/src/screens/PotsScreen.tsx` và `apps/mobile/src/components/PotCard.tsx` cho danh sách và thẻ Nồi.
- `apps/mobile/src/components/PotPortionPicker.tsx`, `PotCookedWeightEditor.tsx` và `PotMacroValues.tsx` cho sheet và macro.
- `apps/mobile/src/lib/potPresentation.ts` cho dữ liệu trình bày, lựa chọn và ánh xạ đối số ghi bữa.
- `apps/mobile/src/screens/DesignSystemPreviewScreen.tsx` và `PotsPreview.tsx` cho Prototype DEV.
- `apps/mobile/tests/potsV2.test.mjs` và walkthrough này.

## Nghiệm thu trên Samsung Galaxy S23 FE

Chủ dự án xác nhận nghiệm thu giao diện và trải nghiệm tổng thể ngày 07/12/2026. Checklist dưới đây được giữ làm hồ sơ. Kích thước và font lớn, bàn phím, Back, Reduce Motion, các tình huống biên và thời điểm điều hướng từ thông báo giữ trạng thái Pending QA ở từng ca chưa có xác nhận riêng.

Kết nối APK dev hiện có với Metro của workspace LANG bằng `npx expo start --dev-client --clear` trong `apps/mobile`. Chạy mục 11 trước để thử lỗi và lưu mô phỏng. Dùng tài khoản thử trên môi trường dev cho kiểm thử ghi thật. Lưu phần ăn tạo dòng nhật ký và thay đổi tỷ lệ đã ăn, cân chín thay đổi gram cả Nồi, Đã hết/Mở lại đổi trạng thái và xác nhận trên Home tạo Nồi thật trong tài khoản thử.

1. So hai nhóm **Đang có (N)** và **Đã hết**. Kéo làm mới và xem trạng thái rỗng/lỗi bằng fixture.
2. Mở và thu gọn nguyên liệu. Xem ảnh, tên dài, tổng kcal, kcal/phần và đủ ba macro ở 360–430dp với cỡ chữ mặc định và cỡ chữ lớn.
3. Cân chín, lưu `900,5`, mở lại để kiểm tra giá trị, sửa rồi xóa bằng đầu vào trống. Thử Hủy để xác nhận dữ liệu chưa đổi.
4. Ghi phần ăn theo tỷ lệ và theo gram từ Nồi đã cân. Đối chiếu phần còn lại và nhật ký Hôm nay sau mỗi lần lưu.
5. Đánh dấu một Nồi đã hết rồi mở lại. Đối chiếu Nồi thuộc đúng nhóm và số lượng cập nhật.
6. Chạm **+ Thêm nồi**, xác nhận về Hôm nay mà không bật bàn phím hoặc mic. Tạo Nồi qua luồng hiện có.
7. Trong Prototype, thử Back, bật Reduce Motion, bấm nhanh trong lúc đang lưu, và thử lại sau lỗi. Xác nhận nút Lưu/Hủy và Ghi vào hôm nay dùng được khi mở bàn phím.
8. Nếu có lịch nhắc thử, chạm thông báo trong lúc sheet còn mở. Xác nhận Home chỉ nhận focus sau khi sheet và nền mờ đã đóng.

Hạn chế khẩu phần vượt lượng còn lại đã được ghi nhận tại [LANG-KI-008](problems/KNOWN_ISSUES.md#lang-ki-008--khẩu-phần-vượt-lượng-nồi-còn-lại).
