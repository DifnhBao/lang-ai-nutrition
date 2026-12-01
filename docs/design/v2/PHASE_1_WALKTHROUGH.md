# LẠNG UI/UX Redesign V2 — Hồ Sơ Nghiệm Thu Kỹ Thuật Phase 1 (`PHASE_1_WALKTHROUGH`)

> **Nhánh làm việc:** `feature/ui-ux-redesign-v2` (không merge `main`, không tự push remote)  
> **Trạng thái Phase 1:** **Đã đóng triển khai kỹ thuật (Closed for Engineering)** — được Chủ dự án chấp nhận kết quả kỹ thuật và cho phép chuyển sang **Phase 2A (Asset Inventory)**.  
> **Nguyên tắc ghi nhận QA:** Chỉ ghi `PASS` cho kiểm thử tự động đã chạy và `APPROVED` cho các định hướng Prototype đã được Chủ dự án xác nhận; **không** tự ghi nhận xác minh trực quan cho các tinh chỉnh thực hiện *sau* thời điểm chụp screenshot hoặc các luồng/màn hình chưa được xác nhận đầy đủ.

---

## 1. Tóm tắt Phạm Vi Đã Thực Hiện Ở Phase 1

1. **Chuẩn hóa tài liệu & ảnh tham chiếu (`docs/design/v2/`):**
   - Đổi tên bảo toàn nguyên vẹn 100% byte gốc (khớp SHA-256) cho 3 ảnh mockup:
     - `reference-01-core-experience.png` (`1.899.030` bytes)
     - `reference-02-pots-pantry.png` (`2.255.310` bytes)
     - `reference-03-profile-supporting.png` (`2.297.303` bytes)
   - Lưu trữ hồ sơ gốc [PHASE_0_AUDIT_AND_IMPLEMENTATION_PLAN.md](PHASE_0_AUDIT_AND_IMPLEMENTATION_PLAN.md) cập nhật đầy đủ các quyết định **D01–D05**.
   - Biên soạn đặc tả thị giác 12 mục [VISUAL_SPEC.md](VISUAL_SPEC.md), thống nhất ngưỡng vượt mục tiêu hiện có **`+80 kcal`** (loại bỏ mâu thuẫn với con số `103%`).
2. **Design System V2 (`apps/mobile/src/theme/`):**
   - Bảng màu semantic V2 (`Warm Ivory #F7F5EE`, `Forest Green #214E39`, `Soft Sage #DCE8D2`, `Fresh Lime #C6E58A`, `Natural Sand #E9CBA7`, `Deep Ink #263D2E`, giữ nguyên ngữ nghĩa màu Macro `Protein #2563EB` / `Carb #D97706` / `Fat #E11D48`), duy trì đầy đủ alias tương thích V1.
   - Bổ sung `typography.ts` (thang chữ tiếng Việt + `TABULAR_NUMS` + `FONT_SCALE_CAPS`) và `formatters.ts` (`formatViNumber`, `formatViDecimal`, `formatVietnamFullDate`, `formatVietnamShortDate`, `calcBmi`).
   - Tinh chỉnh `SHADOWS.card` (`CARD_SHADOW`) về `elevation: 0, shadowOpacity: 0.02` ưu tiên nền kem `#FCFBF7` + viền mảnh `1px #E5E1D5`; giữ `elevation: 2` cho `SurfaceCard variant="elevated"` và `elevation: 3` cho CTA.
   - Tăng tương phản `inkSubtle` lên `#6D7E73` (~4.0–4.15:1 trên nền sáng) cho placeholder.
3. **7 Reusable UI Components thuần React Native (`apps/mobile/src/components/ui/`):**
   - `CalorieRing.tsx` & `calorieRingMath.ts`: Vòng tiến độ thuần RN (0 native dependency). Trạng thái `progress` (`0% < pct < 100%`) dùng chuyển sắc `#BCE07E → #579655 → #214E39` với các đoạn capsule xoay tiếp tuyến đặt qua GPU float `transform` (`translateX`, `translateY`, `rotate`) để giảm gợn mép mà không tăng số View; trạng thái `complete` dùng 1 vòng border `COLORS.forest` liền mạch (`✓ Đủ`); trạng thái `over` (`> +80 kcal`) dùng 1 vòng border `COLORS.overTarget` liền mạch kèm nhãn `"Vượt mục tiêu"`.
   - `SurfaceCard.tsx`: 5 biến thể (`default`, `elevated`, `subtle`, `warm`, `warning`).
   - `BottomSheetModal.tsx`: Hỗ trợ `useKeyboardHeight()` trên Android edge-to-edge, `KeyboardAvoidingView` trên iOS, `onRequestClose` cho nút Back Android, khóa đóng khi `busy=true`, nút đóng `44×44dp` và các slot trang trí/footer.
   - `PrimaryButton.tsx`: 4 biến thể (`primary`, `secondary`, `ghost`, `danger`), 3 kích thước (`lg`, `md`, `sm`), tách riêng nền `primaryLoading` (`#2F654A`) để spinner `#FFFFFF` đạt tương phản cao (~6.8:1 AAA).
   - `MacroProgressBar.tsx`: Hỗ trợ `protein`, `carb`, `fat`, `kcal`, `pot` kèm `accessibilityRole="progressbar"` & `accessibilityValue`.
   - `SegmentedControl.tsx`: Pill selector (`Đang có (N) | Đã hết`).
   - `StatusBanner.tsx`: Tonal banners (`success`, `info`, `warning`, `error`) kèm huy hiệu ký hiệu phi màu sắc (`✓`, `i`, `!`, `×`) và `EmptyStateCard`.
4. **Màn hình Prototype kiểm chứng giới hạn trong Development (`__DEV__`):**
   - `DesignSystemPreviewScreen.tsx` cùng điểm mở từ `ConnectionCheckScreen.tsx` và `App.tsx` được khóa chặt bằng điều kiện `__DEV__` (không đi vào production).

---

## 2. Danh sách File Thay Đổi Ở Phase 1

| File | Trạng thái | Mục đích |
|---|---|---|
| `docs/design/v2/reference-01-core-experience.png` | Đổi tên | Chuẩn hóa ảnh tham chiếu số 1 (Home, Voice, Confirmation) |
| `docs/design/v2/reference-02-pots-pantry.png` | Đổi tên | Chuẩn hóa ảnh tham chiếu số 2 (Pots, Pantry) |
| `docs/design/v2/reference-03-profile-supporting.png` | Đổi tên | Chuẩn hóa ảnh tham chiếu số 3 (Profile, Supporting) |
| `docs/design/v2/PHASE_0_AUDIT_AND_IMPLEMENTATION_PLAN.md` | Tạo mới | Lưu kế hoạch gốc kèm quyết định D01–D05 |
| `docs/design/v2/VISUAL_SPEC.md` | Tạo mới | Đặc tả thị giác & quy tắc kỹ thuật UI V2 |
| `docs/design/v2/PHASE_1_WALKTHROUGH.md` | Tạo mới | Hồ sơ nghiệm thu & theo dõi trạng thái QA của Phase 1 |
| `apps/mobile/src/theme/formatters.ts` | Tạo mới | Hàm định dạng số/ngày tiếng Việt & `calcBmi` thuần TS |
| `apps/mobile/src/theme/tokens.ts` | Chỉnh sửa | Semantic tokens V2 + alias tương thích V1 + `SHADOWS` |
| `apps/mobile/src/theme/typography.ts` | Tạo mới | Hệ thống phân cấp chữ & giới hạn font scaling |
| `apps/mobile/src/components/ui/calorieRingMath.ts` | Tạo mới | Toán học cung tròn, nội suy màu & trạng thái ca biên `CalorieRing` |
| `apps/mobile/src/components/ui/CalorieRing.tsx` | Tạo mới | Vòng tròn tiến độ kcal thuần React Native |
| `apps/mobile/src/components/ui/SurfaceCard.tsx` | Tạo mới | Thẻ nền chuẩn V2 |
| `apps/mobile/src/components/ui/BottomSheetModal.tsx` | Tạo mới | Khung Bottom Sheet chuẩn V2 |
| `apps/mobile/src/components/ui/PrimaryButton.tsx` | Tạo mới | Nút hành động chuẩn V2 |
| `apps/mobile/src/components/ui/MacroProgressBar.tsx` | Tạo mới | Thanh tiến độ dinh dưỡng & Nồi |
| `apps/mobile/src/components/ui/SegmentedControl.tsx` | Tạo mới | Thanh chuyển phân đoạn dạng pill |
| `apps/mobile/src/components/ui/StatusBanner.tsx` | Tạo mới | Thông báo trạng thái có ký hiệu phi màu sắc & `EmptyStateCard` |
| `apps/mobile/src/components/ui/index.ts` | Tạo mới | Barrel export cho `components/ui` |
| `apps/mobile/src/screens/DesignSystemPreviewScreen.tsx` | Tạo mới | Màn hình Prototype kiểm chứng nội bộ (`__DEV__` only) |
| `apps/mobile/src/screens/ConnectionCheckScreen.tsx` | Chỉnh sửa | Thêm nút mở Prototype khi `__DEV__ === true` |
| `apps/mobile/App.tsx` | Chỉnh sửa | Nối state hiển thị Prototype khi `__DEV__ === true` |
| `apps/mobile/tests/designSystemV2.test.mjs` | Tạo mới | Unit tests kiểm chứng `CalorieRing`, formatters & `calcBmi` |

---

## 3. Kết Quả Kiểm Thử Tự Động (Đã Xác Minh)

| Lệnh kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `npm run sync:check` | **PASS** | `OK — 6 file(s) in sync across 2 targets.` |
| `npm run typecheck` | **PASS** | `packages/shared` & `apps/mobile` (`tsc --noEmit`) — 0 lỗi |
| `npm run test:shared` | **PASS** | **27/27 tests** (8 suites), 0 failures |
| `node --test apps/mobile/tests/designSystemV2.test.mjs` | **PASS** | **8/8 tests**, 0 failures |

---

## 4. Ma Trận Trạng Thái Xác Minh (Verified) vs. Chờ Kiểm Chứng (Pending)

| Hạng mục | Trạng thái chính thức | Cơ sở ghi nhận |
|---|---|---|
| Định hướng bảng màu V2, Typography, `MacroProgressBar`, `SegmentedControl`, `PrimaryButton`, `StatusBanner`, bố cục cơ bản `BottomSheetModal`, giải pháp nền `CalorieRing` thuần RN | **APPROVED (Bởi Chủ dự án)** | Chủ dự án đã rà soát Prototype lần 1 trên Samsung Galaxy S23 FE và phê duyệt định hướng |
| Kiểm tra đồng bộ contract, TypeScript strict (`shared` + `mobile`), unit tests logic dinh dưỡng & toán học `CalorieRing` | **PASS (Tự động)** | Đã chạy lại toàn bộ sau đợt Final Refinement |
| Hiển thị trực quan của đợt **Final Refinement** (`CalorieRing` giảm gợn mép + liền mạch ở 100%/Over + nhãn `"Vượt mục tiêu"`, `SurfaceCard` giảm bóng `elevation: 0`, spinner `PrimaryButton` trên nền `forestMid`, placeholder `#6D7E73`, huy hiệu ký hiệu `StatusBanner`) | **PENDING VISUAL CHECK** | Các thay đổi này được thực hiện *sau* bộ screenshot lần 1; sẽ đối chiếu trực quan tiếp trên S23 FE khi nghiệm thu các phase kế tiếp |
| Tương tác thực tế của `BottomSheetModal` trên thiết bị: nâng bàn phím khi focus `TextInput`, nút Back phần cứng Android khi `busy=false` và khóa chặn khi `busy=true` | **PENDING INTERACTION CHECK** | Chưa có xác nhận tương tác trực tiếp từ Chủ dự án; giữ nguyên trong danh sách kiểm thử bắt buộc khi tích hợp vào Voice/Confirmation/Pots/Profile (Phase 4–7 & Phase 9) |
| Kiểm thử trực quan & regression đầy đủ các màn hình và luồng nghiệp vụ hiện có (`Home`, `Voice Recording`, `Camera & Label M5`, `AI Confirmation`, `Pots`, `Profile`, `Login`) | **PENDING REGRESSION CHECK** | Bảo toàn trạng thái Pending; không tự ghi nhận xác minh qua screenshot đối với các màn hình chưa được kiểm thử chuyên biệt (như `Pots`, `Profile`, `Camera/Label`, `Confirmation`), sẽ kiểm thử toàn diện ở từng phase tương ứng và Phase 9 |
