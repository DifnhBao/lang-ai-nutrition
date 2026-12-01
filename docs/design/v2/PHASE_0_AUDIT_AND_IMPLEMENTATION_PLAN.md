# LẠNG UI/UX Redesign V2 — Báo Cáo Audit & Implementation Plan (Phase 0 — Đã Phê Duyệt Có Điều Kiện)

> **Tên đợt nâng cấp:** LẠNG UI/UX Redesign V2 — Modern Vietnamese Nutrition  
> **Phong cách:** Vietnamese Organic × Premium Lifestyle  
> **Tên thương hiệu chính thức:** **LẠNG** (1 lạng = 100g). Tuyệt đối không viết sai thành LẶNG, LÃNG hoặc LANG.  
> **Nhánh làm việc:** `feature/ui-ux-redesign-v2` (không merge trực tiếp vào `main`, không tự push remote)  
> **Trạng thái nguồn nền đã xác minh:** `npm run sync:check` PASS (6 file đồng bộ 2 đích) · `apps/mobile npx tsc --noEmit` PASS  
> **Trạng thái phê duyệt:** **Đã phê duyệt có điều kiện (D01–D05)** — Đang triển khai **Phase 1**.

---

## 0. Các Quyết Định Đã Phê Duyệt (D01–D05) & Điều Kiện Bắt Buộc Toàn Dự Án

| Mã | Hạng mục | Quyết định đã phê duyệt | Điều kiện ràng buộc cho các phase tiếp theo |
|---|---|---|---|
| **D01** | Illustration & Asset System | Kết hợp `vnlogos` (MIT cho dishes/lines; Trademark nominative cho brands) + bộ minh họa màu nước hữu cơ riêng cho LẠNG. | Không dùng emoji làm hệ thống minh họa chính. **Phase 2 bắt đầu bằng kiểm kê + bộ mẫu 6–8 hình đại diện** (`phở bò`, `ức gà`, `trứng`, `cơm trắng`, `chuối`, `thịt kho trứng`, `phong cảnh ruộng bậc thang`, `cành lá`) trình chủ dự án duyệt phong cách trước khi sản xuất toàn bộ. Có thể kết hợp tài nguyên do chủ dự án cung cấp (ví dụ ChatGPT Image Generation). Tách rõ độ phủ: **hình chính xác / hình tương đương / fallback theo nhóm**. Mục tiêu tổng dung lượng `< 2MB` nhưng không đánh đổi chất lượng thị giác bất hợp lý. |
| **D02** | Bottom Navigation | Giữ **3 tab thật**: `Hôm nay` · `Nồi của tôi` · `Cá nhân`. | Kiến trúc sẵn sàng mở rộng thành **4 tab** khi M6 (`Tủ đồ`) hoàn thiện. Không đưa tab Tủ đồ rỗng, preview hay chức năng chưa hoạt động vào production. |
| **D03** | Camera & CaptureBar | Giữ nút **Camera** (M5 Nhãn dinh dưỡng) ngay trong `CaptureBar` Forest Green ở vùng ngón cái: `[Micro] [Ghi bữa ăn — Nói hoặc nhập món ăn...] [Camera] [Keyboard]`. | Bảo toàn đầy đủ nhập chữ, ghi âm và chụp ảnh nhãn. Vùng chạm riêng biệt ≥ 44×44px, không chồng lấn/kích hoạt nhầm. Không đưa Camera lên Header. |
| **D04** | Profile (`Cá nhân`) | Áp dụng bố cục **Reference 03**: Header Avatar · Chỉ số cơ thể (Cân nặng, Chiều cao, BMI) · Mục tiêu dinh dưỡng (kcal/P/C/F) · Khẩu phần quen thuộc · Vận động & mục tiêu · Kiểm tra kết nối · Đăng xuất. | Bảo toàn toàn bộ **6 bottom sheet** chỉnh sửa và nghiệp vụ hiện có. Không thêm tiến độ tăng cơ hay thống kê giả. **Không diễn giải BMI thành chẩn đoán sức khỏe.** Xử lý an toàn trường hợp hồ sơ thiếu dữ liệu. |
| **D05** | Nút `+ Thêm nồi` | Tái sử dụng luồng nhập chữ & giọng nói hiện có với ngữ cảnh tạo Nồi. | **Trước khi triển khai Phase 6**, bắt buộc kiểm chứng `hint: 'cook'` được hỗ trợ đầy đủ end-to-end từ client → Edge Function `/parse` → prompt, không chỉ tồn tại trong zod schema. Không tự động bật micro khi mở luồng; không tạo form thủ công mới; không đổi backend/API contract; không tự lưu Nồi chưa xác nhận; kiểm thử đầy đủ hủy, chuyển phương thức, quay lại Pots và chống gửi trùng. |

**Điều kiện kỹ thuật xuyên suốt (áp dụng Phase 1–9):**
- **Design Tokens:** Duy trì alias tương thích với các component V1 trong giai đoạn chuyển đổi; không đánh mất trạng thái `warning`, `disabled`, `error` hay ngữ nghĩa màu macro; kiểm tra độ tương phản trên nền sáng.
- **Voice Recording (Phase 4):** Ưu tiên tái sử dụng logic ghi âm hiện có (không refactor toàn bộ chỉ để đổi UI); metering của `expo-audio` phải được kiểm chứng trên APK & Samsung Galaxy S23 FE thực tế; không giả lập transcript hay sóng âm.
- **Confirmation (Phase 5):** Không tự thay đổi quy tắc stepper gram, khẩu phần hoặc giới hạn validation hiện có; mọi đề xuất thay đổi nghiệp vụ phải trình riêng.
- **Không thêm native dependency / không yêu cầu build lại APK.**

---

## 1. Tài liệu tham chiếu chuẩn hóa (`docs/design/v2/`)

| Thứ tự ưu tiên | File chuẩn hóa | Vai trò chính thức | Lưu ý bắt buộc |
|---|---|---|---|
| **1 (Cao nhất)** | [reference-01-core-experience.png](reference-01-core-experience.png) | Chuẩn thị giác cho **Home (`Hôm nay`)**, **Voice Recording** và **AI Confirmation** | Header trong ảnh viết nhầm "LẶNG" → sửa thành **LẠNG** |
| **2** | [reference-02-pots-pantry.png](reference-02-pots-pantry.png) | Chuẩn cho **Pots (`Nồi của tôi`)** và **Pantry (`Tủ đồ`)** | Bỏ qua thẻ "Tiến độ mục tiêu" giả ở Profile & tồn kho ở Pantry |
| **3** | [reference-03-profile-supporting.png](reference-03-profile-supporting.png) | Tài liệu bổ sung — **ưu tiên bố cục Profile (`Cá nhân`)** | Không lấy nhãn hạn sử dụng ("Còn 2 ngày") ở Pantry |

Tài liệu đặc tả thị giác chi tiết đi kèm: **[VISUAL_SPEC.md](VISUAL_SPEC.md)**.

---

## 2. Tóm tắt kết quả Audit mã nguồn hiện tại (Đã xác minh)

### 2.1 Môi trường & giới hạn kỹ thuật Mobile
- **Phiên bản lõi** (`apps/mobile/package.json`): Expo `~58.1.0`, React `19.3.0`, React Native `0.88.1`, TypeScript `~6.0.3` (strict), Zod `3.24.2`, Supabase JS `^2.119.2`.
- **12 native modules đã đóng gói trong APK Dev Build:** `expo-dev-client`, `expo-audio`, `expo-camera`, `expo-image-manipulator`, `expo-notifications`, `expo-sqlite`, `expo-file-system`, `expo-web-browser`, `expo-linking`, `expo-crypto`, `@react-native-async-storage/async-storage`, `@react-native-community/netinfo`.
- **Các gói đồ họa/UI KHÔNG có trong APK (đã xác minh vắng mặt trong `node_modules`):** `react-native-svg`, `expo-linear-gradient`, `expo-font`, `@expo/vector-icons`, `react-native-reanimated`.
- **Điều hướng hiện tại (`apps/mobile/App.tsx`):** State-based Bottom Tab Bar thuần TypeScript với 3 tab (`home`, `pots`, `profile`), tự ẩn Tab Bar khi `keyboardHeight > 0` (`useKeyboardHeight.ts`).

### 2.2 Hiện trạng triển khai nghiệp vụ so với `docs/ROADMAP.md`
- **M1–M4:** Đã hoàn thiện cả backend (migrations `000001`–`000004`, Edge Functions `/parse` & `/match`) lẫn mobile (`HomeScreen`, `PotsScreen`, `ProfileScreen`, `LoginScreen`, `ConnectionCheckScreen`, `CaptureBar`, `VoiceHoldButton`, `ConfirmationCard`, `DaySummary`, `QuickRepeatList`, `PotCard`, `PotPortionPicker`).
- **M5 (Ảnh ① Nhãn dinh dưỡng):** Đã có đầy đủ mã nguồn mobile (`lib/media.ts`, `screens/CameraCaptureModal.tsx`, `components/LabelConfirmCard.tsx`, kết nối trong `HomeScreen.tsx` & `CaptureBar.tsx`).
- **M6 (Ảnh ② Hóa đơn + Tủ đồ) & M7 (Outbox Offline, Nhắc giờ ăn, Nút Eval):** Chưa triển khai (chưa có migration `000005_rpc_pantry.sql`, `PantryScreen`, `ReceiptConfirmCard`, `outbox.ts`, `notifications.ts`).

### 2.3 Nợ kỹ thuật giao diện cần khắc phục
- `LoginScreen.tsx` và `ConnectionCheckScreen.tsx` đang hardcode bảng màu cũ (`#F8FAFC`, `#15803D`, `#CBD5E1`, `#0F766E`), chưa dùng `tokens.ts`.
- Toàn app đang sử dụng bảng màu V1 xám lạnh (`#F5F6F3`) và xanh tươi (`#16A34A`), biểu tượng vẽ bằng khối hình học thô, chưa có minh họa thực phẩm.

---

## 3. Đánh giá tích hợp `vnlogos` (`RinNguyens/vnlogos`)

- **Dishes (`logos/dishes/`):** **36 món đặc sản Việt** (SVG 200×200 màu đầy đủ — `pho-bo`, `bun-bo-hue`, `com-tam`, `ca-kho-to`, `com-ga`, `bun-cha`, `banh-mi-hoi-an`, `banh-cuon`, `goi-cuon`, `hu-tieu-nam-vang`, `xoi-xeo`, `ca-phe-sua-da`…). **Giấy phép: MIT License** (tác phẩm gốc vẽ cho `vnlogos`, xác nhận tại `TRADEMARKS.md`).
- **Line Icons (`logos/lines/`):** **496 icon văn hóa/địa danh 31 tỉnh** (SVG 24px `currentColor` — `khue-van-cac`, `ruong-bac-thang-mu-cang-chai`, `ca-kho-vu-dai`…). **Giấy phép: MIT License.**
- **Merchant Brands (`logos/brands/`):** **179 thương hiệu**, có 7 siêu thị (`bach-hoa-xanh.png`, `winmart`, `coopmart`, `aeon`, `lotte-mart`, `go`, `mm-mega-market`) và 5 CH tiện lợi. **KHÔNG thuộc MIT** — là Trademark của chủ sở hữu, chỉ dùng để *nhận diện* (nominative use), không ngụ ý hợp tác. **`Maxidi` chưa có trong `vnlogos`** → dùng `BrandLogo` fallback trung tính.
- **Chiến lược tích hợp cho React Native (0 native deps):** Không import `vnlogos/react`. Sử dụng script offline rasterize SVG sang **PNG nền trong suốt** (và PNG đơn sắc cho `AppIcon`/`CategoryIcon` dùng `tintColor`), lưu trong `apps/mobile/assets/illustrations/` kèm `ATTRIBUTION.md`.
- **Phân tách độ phủ (D01):**
  - *Hình chính xác (Exact):* Món đặc sản từ `vnlogos` + ~26 nguyên liệu cốt lõi trong `foods_v1.csv` được vẽ/chọn lọc riêng.
  - *Hình tương đương (Equivalent):* Các biến thể cùng nhóm hình ảnh (ví dụ `ức gà luộc` / `ức gà phi lê`, `cải thìa` / `cải ngọt` / `rau muống`).
  - *Fallback theo nhóm (Category Fallback):* Món riêng, `ai_estimate` hoặc món mới chưa có map → rơi về minh họa nhóm thực phẩm hoặc bát cơm nhà/rổ nguyên liệu cùng phong cách (0% emoji).

---

## 4. Phân biệt chức năng đã có vs. Mockup-Only

| Thành phần trong Mockup | Trạng thái thực tế | Xử lý chính thức trong V2 |
|---|---|---|
| Nút Chuông thông báo (Home) | M7 chưa làm | Không gắn nút chết; giữ slot chờ M7 |
| Icon Lịch & "Xem chi tiết >" (Home) | v1.5 chưa có | Không gắn nút chết; hiển thị số bữa thực / toggle mở rộng |
| Thiếu nút Camera trên CaptureBar | **M5 đã có** | **Bắt buộc giữ** trong `CaptureBar` (D03) |
| Thiếu "Ăn lại nhanh" (`QuickRepeatList`) | **M2 đã có** | **Bắt buộc giữ** trên Home dạng thẻ ngang gọn V2 |
| Live transcript khi đang ghi âm | Backend 1-call không hỗ trợ | Không giả lập; hiện câu hướng dẫn + `Tối đa 30 giây` |
| Tab `Tủ đồ` & thanh tồn kho / hạn dùng | M6 chưa làm; v1 cấm trừ tồn kho | Giữ 3 tab thật (D02); Phase 8 chỉ làm đặc tả + reusable components đúng PRD v1 |
| Thẻ "Tiến độ tăng 3,5kg cơ" & Thống kê (Ref 02 Profile) | v1.5 chưa có | Dùng bố cục Profile Ref 03 với 100% số liệu thật (D04) |

---

## 5. Lộ trình triển khai 9 Phase (Đã cập nhật theo D01–D05)

- **Phase 1 (Đang thực hiện — Đã phê duyệt):** Chuẩn hóa tài liệu Phase 0 & 3 file ảnh tham chiếu; tạo `VISUAL_SPEC.md`; xây dựng Design System V2 (`tokens.ts` giữ alias V1 + `typography.ts`); xây 7 reusable UI components thuần RN (`SurfaceCard`, `BottomSheetModal`, `PrimaryButton`, `MacroProgressBar`, `CalorieRing`, `SegmentedControl`, `StatusBanner`) + unit test toán học & prototype kiểm chứng trên S23 FE.
- **Phase 2 (Chờ duyệt sau Phase 1):** Kiểm kê tài nguyên + **sản xuất bộ mẫu 6–8 hình đại diện** (`phở bò`, `ức gà`, `trứng`, `cơm trắng`, `chuối`, `thịt kho trứng`, `phong cảnh ruộng bậc thang`, `cành lá`) trình chủ dự án duyệt phong cách → sau khi duyệt mới sản xuất toàn bộ bộ asset, tích hợp `vnlogos` offline PNG, `ATTRIBUTION.md`, `illustrationResolver.ts` + 5 components (`FoodIllustration`, `IngredientIllustration`, `BrandLogo`, `CategoryIcon`, `AppIcon`).
- **Phase 3:** Redesign Home (`HomeScreen`, `DaySummary`, `QuickRepeatList`, `CaptureBar` theo D03, Bottom Tab Bar 3 tab mở rộng sẵn cho 4 tab theo D02) → screenshot S23 FE đối chiếu Reference 01.
- **Phase 4:** Redesign Voice Recording (`VoiceRecordingSheet`, `VoiceWaveform`) tái sử dụng logic ghi âm hiện có, kiểm chứng `expo-audio` metering thật trên S23 FE → đối chiếu Reference 01.
- **Phase 5:** Redesign AI Confirmation (`ConfirmationCard`) theo Reference 01, bảo toàn 100% nghiệp vụ (`confirmation.ts`, 8 luồng xác nhận, không tự đổi quy tắc stepper/validation) → đối chiếu Reference 01.
- **Phase 6:** Kiểm chứng end-to-end `hint: 'cook'` (D05) → Redesign Pots (`PotsScreen`, `PotCard`, `PotPortionPicker`) theo Reference 02 → đối chiếu Reference 02.
- **Phase 7:** Redesign Profile theo Reference 03 (D04, bảo toàn 6 bottom sheet, không chẩn đoán BMI) + đồng bộ màn hình phụ (`LoginScreen`, `ConnectionCheckScreen`, `CameraCaptureModal`, `LabelConfirmCard`).
- **Phase 8:** Pantry Design Readiness (`PANTRY_SPEC.md`, `CategoryFilterPills`, `PantryItemCard` sẵn sàng cho M6, không tồn kho/hạn dùng, không gắn tab chết).
- **Phase 9:** Visual QA toàn diện trên Samsung Galaxy S23 FE, regression full flow, cập nhật `docs/UI_UX_SYSTEM.md`, bàn giao review trước khi merge.
