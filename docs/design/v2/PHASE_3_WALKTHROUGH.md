# LẠNG UI/UX Redesign V2 — Phase 3 Walkthrough (`Home Redesign`)

> **Nhánh làm việc:** `feature/ui-ux-redesign-v2` (chưa merge `main`, chưa push remote)  
> **Trạng thái Phase 3:** **Đã đóng triển khai kỹ thuật và nghiệm thu định hướng thẩm mỹ** (Chủ dự án đã kiểm chứng Phase 3 Final Refinement trên Samsung Galaxy S23 FE và phê duyệt chuyển sang **Phase 4 — Voice Recording Redesign**).  
> **Phạm vi thực hiện:** Phase 3 — Home Redesign (kèm đóng Visual QA Phase 2D.1 và gia cố `illustrationResolver.ts`).  
> **Chuẩn thị giác đối chiếu:** [reference-01-core-experience.png](reference-01-core-experience.png) (màn hình đầu tiên — `Hôm nay`).  
> **Khóa phạm vi đã tuân thủ:** Không triển khai Phase 4 (`VoiceRecordingSheet` / waveform), không redesign `ConfirmationCard`, `PotsScreen` hay `ProfileScreen`, không triển khai M6/Tủ đồ, không tạo thêm 40 ảnh Batch 2–4B, không sửa DB/API/AI pipeline/logic dinh dưỡng, không thêm native dependency (không yêu cầu build lại APK).

---

## 1. Những Gì Đã Triển Khai

### 1.1 Đóng Nghiệm Thu Trực Quan Phase 2D.1
- Cập nhật [PHASE_2D1_WALKTHROUGH.md](PHASE_2D1_WALKTHROUGH.md) theo kết quả kiểm chứng trực tiếp của chủ dự án trên Samsung Galaxy S23 FE (Mục 8 Prototype UI V2: Wordmark, avatar, brand leaf, 21 UI icons, 14 hình minh họa 32–58dp, 2 fallback tách nền trên 3 nền màu, phong cảnh & cành lá, Asset Mapping & Sống/Chín đều **Đạt**).
- Chính thức khóa **Wordmark biến thể B** (`variant="leaf"`, có mầm lá trên chữ G) làm mặc định cho Home; giữ nguyên biến thể A (`plain`) trong `assetRegistry.ts`.
- Bảo toàn nguyên vẹn toàn bộ mục **QA Pending** từ Phase 1 và các tương tác/regression chưa kiểm chứng.

### 1.2 Gia Cố `illustrationResolver.ts`
- **Kiểm tra xung đột `source_ref` ↔ `state` / `name` trước khi trả kết quả ở Bước 1 (`resolveSourceRefConflict`):**
  - Chặn hoàn toàn việc trả ảnh ức gà sống (`ing_chicken_breast`) khi `state === 'cooked'` hoặc tên chứa từ khóa chín (`luộc`, `áp chảo`, `nướng`…), kể cả khi `sourceRef = 'FDC-171077'`.
  - Chặn hoàn toàn việc trả hình cơm trắng chín (`ing_white_rice`) khi `state === 'raw'` hoặc tên là gạo sống (`gạo tẻ`, `gạo ST25`…), kể cả khi `sourceRef = 'VN-C01C'`.
  - Chặn việc trả ảnh trứng nguyên/luộc (`ing_eggs`) khi tên là trứng ốp la/chiên, và trả fallback trung tính (`fallback_meal_bowl`) khi `sourceRef` mâu thuẫn hoàn toàn với tên thực phẩm.
- **Bảo vệ alias theo ngữ cảnh (`COMPOSITE_DISH_MARKERS`, khớp ranh giới từ chính xác qua `hasAnyPhrase`, không dùng substring rộng):**
  - Ngăn các món phức hợp (`Salad ức gà`, `Bánh chuối nướng`, `Sinh tố chuối`, `Canh trứng gà cà chua`, `Cơm trắng rang tỏi`, `Rau câu dừa`) bị gán nhầm hình nguyên liệu đơn lẻ.
  - Bảo toàn 100% các món ăn hoàn chỉnh đã có hình chính xác ở Bước 3 (`Phở bò`, `Bún bò Huế`, `Cơm tấm`, `Cơm gà`, `Bánh mì thịt`, `Trà đá`, `Thịt kho trứng`).
- **Độ phủ trên 80 dòng `tools/data/foods_v1.csv`:** Giữ nguyên chính xác **5 Exact / 3 Representative / 72 Safe Fallback** (đã kiểm chứng tự động).
- **Ghi nhận các nhánh alias đang hard-code fallback chờ mở rộng ở Phase 2D.2 (khi có Batch 2–4B):**
  - `ing_chicken_breast_cooked` (ức gà chín), `ing_rice_grain` (gạo tẻ sống), `ing_egg_fried` (trứng ốp la/chiên), `pot_ca_kho_to`, `pot_canh_chua`, `pot_canh_rau`, `fallback_pot_clay`.

### 1.3 Thiết Kế Lại Màn Hình `Hôm nay` & Điều Hướng Đáy
1. **Home Header ([HomeScreen.tsx](../../../apps/mobile/src/screens/HomeScreen.tsx)):**
   - `<BrandWordmark variant="leaf" height={26} />` + phụ đề `"Trợ lý dinh dưỡng AI của bạn"`.
   - Nút Avatar thiên nhiên hình tròn `38×38dp` (`<EditorialIllustration id="avatar_nature" circular />`, `hitSlop={6}` đạt vùng chạm ≥ `44×44dp`) điều hướng sang tab **Cá nhân**.
   - Không tạo nút Chuông hay Lịch giả.
2. **Hero & DaySummary ([DaySummary.tsx](../../../apps/mobile/src/components/DaySummary.tsx) + [homePresentation.ts](../../../apps/mobile/src/lib/homePresentation.ts)):**
   - Bố cục thoáng trực tiếp trên nền Warm Ivory `#F7F5EE` (không bọc khung thẻ nặng).
   - Phần trên: Tiêu đề `Hôm nay` + ngày tiếng Việt thật (`formatVietnamFullDate()`) + phong cảnh `<EditorialIllustration id="hero_rice_terrace" />` ở góc phải (`pointerEvents="none"`, không che chữ hay chặn chạm).
   - Phần dinh dưỡng 2 cột: `CalorieRing` `136×136dp` (`120×120dp` khi chiều rộng `< 370dp`) bên trái, cột phải (`flex: 1`) gồm khối `Đã nạp`, thanh tiến độ kcal và 3 cột macro **`Đạm`**, **`Tinh bột`**, **`Chất béo`**.
   - Giữ nguyên thao tác chạm Hero để chuyển giữa 2 chế độ xem dinh dưỡng, giữ nguyên ngưỡng vượt mục tiêu **`+80 kcal`**, đồng bộ ngữ nghĩa giữa con số hiển thị và thanh tiến độ (`đã nạp / mục tiêu`).
   - Không hiển thị số mặc định `2.500 kcal` giả khi thiếu hồ sơ (`profile === null` hoặc `target_kcal <= 0` → trạng thái `unset`), và không hiển thị `0` giả khi dữ liệu ban đầu chưa tải xong (dùng khung skeleton V2).
3. **Ăn lại nhanh ([QuickRepeatList.tsx](../../../apps/mobile/src/components/QuickRepeatList.tsx)):**
   - Thẻ cuộn ngang nền Surface `#FCFBF7`, viền mảnh `#E5E1D5`, co giãn linh hoạt (`minWidth: 164, maxWidth: 204`, không cố định chiều cao gây cắt font scaling), gồm `<FoodIllustration size={32} />`, tên món, gram/kcal thật và nút `+` dùng `<AppIcon name="plus" />`.
   - Bổ sung `quickLogLockRef` khóa đồng bộ phía client (luôn giải phóng trong `finally`) cùng `disabled={busyKey !== null}` để ngăn bấm đúp liên tục tạo nhiều yêu cầu lưu từ UI *(lưu ý: đây là khóa chống double-tap phía client; ở phía DB mỗi lần gọi `commit_meal` tạo một `p_client_id` mới).*
4. **Nhật ký bữa ăn ([DaySummary.tsx](../../../apps/mobile/src/components/DaySummary.tsx) + [ExpandChevron.tsx](../../../apps/mobile/src/components/ExpandChevron.tsx)):**
   - Header `Nhật ký bữa ăn` + `${meals.length} bữa`.
   - Mỗi thẻ dùng `SurfaceCard` gọn nhẹ với `<FoodIllustration size={48} />`, tên bữa · giờ ăn thật, dòng tóm tắt tên món lấy trực tiếp từ `meal_log_items`, tổng kcal tabular và `<ExpandChevron />` nâng cấp bằng `<AppIcon name="chevron-down" />` (giữ nguyên kích thước `28×28dp` tương thích 100% với `PotCard` và `PotsScreen`).
   - Với bữa ≥ 2 món: luôn gắn huy hiệu số món ở góc hình minh họa và ưu tiên bát cơm trung tính (`fallback_meal_bowl`) cho bữa gồm nhiều nguyên liệu rời để không gây hiểu nhầm bữa chỉ có một món; chỉ dùng hình món chính khi là món hoàn chỉnh (`dish_*`) hoặc Nồi (`pot_*`).
   - Bảo toàn trọn vẹn thao tác mở rộng/thu gọn xem từng món chi tiết (`FoodIllustration 28dp`, khối lượng `g`/`% nồi`, huy hiệu `AI ước tính` rõ ràng, kcal). Không thêm mutation sửa/xóa bữa ăn đã lưu ngoài phạm vi.
5. **CaptureBar & VoiceHoldButton ([CaptureBar.tsx](../../../apps/mobile/src/components/CaptureBar.tsx) + [VoiceHoldButton.tsx](../../../apps/mobile/src/components/VoiceHoldButton.tsx)):**
   - Thanh pill **Forest Green** `#214E39` cố định ngay trên Bottom Navigation theo quyết định **D03**: `[Mic | Ghi bữa ăn — Nói hoặc nhập món ăn...] [Camera 44×44] [Keyboard 44×44]`, dùng hoàn toàn `AppIcon`.
   - Bảo toàn 100% logic ghi âm tap-to-start / tap-to-stop / cancel trong `VoiceHoldButton.tsx`. Giữ nguyên một instance `VoiceHoldButton` với `key="capture-voice-button"` tại cùng container cha và vị trí con số 0 cho cả trạng thái nghỉ và đang ghi âm để tránh unmount làm gián đoạn bản ghi; ẩn nút Camera/Keyboard khi đang ghi để tránh thao tác xung đột.
   - Chế độ nhập chữ: thanh nổi `COLORS.surfaceElevated`, tự focus `TextInput`, bảo toàn draft khi thu gọn / mở Camera / gửi lỗi, chỉ xóa draft khi `onSubmitText` trả về `true`, không cộng lặp `paddingBottom` bàn phím.
6. **Bottom Navigation & Phân tách Trạng thái Hồ sơ ([App.tsx](../../../apps/mobile/App.tsx)):**
   - Giữ đúng **3 tab thật** theo **D02**: `Hôm nay` (`tab-home`), `Nồi của tôi` (`tab-pot`), `Cá nhân` (`tab-user`), dùng `AppIcon` tự động đổi fill/outline theo trạng thái active kèm pill `COLORS.sageSoft`.
   - Phân tách rõ 3 trạng thái hồ sơ trong `App.tsx` → `HomeScreen.tsx`: đang tải (`!profileLoaded`), lỗi tải hồ sơ (`profileError` kèm nút `Thử lại`), và đã tải nhưng chưa đặt mục tiêu (`!profile || profile.target_kcal <= 0`).
7. **Trạng thái Empty / Loading / Offline / Error:**
   - Dùng `StatusBanner` và `EmptyStateCard` đồng nhất V2.
   - Tích hợp `@react-native-community/netinfo` (đã có sẵn trong APK) — chỉ hiển thị cảnh báo offline khi `state.isConnected === false` tường minh (không báo khi `null`/chưa xác định và không đánh đồng lỗi server với mất Internet).

---

## 2. Danh Sách File Thay Đổi Ở Phase 3

| File | Trạng thái | Vai trò |
|---|---|---|
| `docs/design/v2/PHASE_2D1_WALKTHROUGH.md` | Chỉnh sửa | Ghi nhận nghiệm thu trực quan Phase 2D.1 & khóa Wordmark biến thể B |
| `apps/mobile/src/assets/illustrationResolver.ts` | Chỉnh sửa | Gia cố kiểm tra xung đột `source_ref`/state/name và Composite Dish Guard |
| `apps/mobile/tests/illustrationSystem.test.mjs` | Chỉnh sửa | Thêm 2 suite kiểm thử xung đột `source_ref` và Composite Dish Guard |
| `apps/mobile/src/lib/homePresentation.ts` | Tạo mới | Pure TS view-model cho `DaySummary` và thẻ Nhật ký bữa ăn |
| `apps/mobile/tests/homeRedesign.test.mjs` | Tạo mới | Unit test cho các ca biên kcal (`+79/+80/+81`), thiếu profile, mục tiêu `0`, số lớn & bữa nhiều món |
| `apps/mobile/src/components/ui/MacroProgressBar.tsx` | Chỉnh sửa | Bổ sung `adjustsFontSizeToFit` (`minimumFontScale` 0.82–0.85) chống cắt chữ macro trên màn hẹp |
| `apps/mobile/src/components/ExpandChevron.tsx` | Chỉnh sửa | Nâng cấp icon dùng `AppIcon` (`chevron-down`) giữ nguyên API & cỡ `28×28dp` |
| `apps/mobile/src/components/DaySummary.tsx` | Chỉnh sửa | Tái cấu trúc Hero 2 cột (`CalorieRing` + `MacroProgressBar` + `hero_rice_terrace`) & Nhật ký bữa ăn V2 |
| `apps/mobile/src/components/QuickRepeatList.tsx` | Chỉnh sửa | Thiết kế thẻ cuộn ngang V2 có `FoodIllustration 32dp`, `AppIcon plus`, loading & empty state |
| `apps/mobile/src/components/VoiceHoldButton.tsx` | Chỉnh sửa | Mở rộng vỏ hiển thị `variant="pill"` bằng `AppIcon`, bảo toàn 100% logic ghi âm |
| `apps/mobile/src/components/CaptureBar.tsx` | Chỉnh sửa | Thiết kế thanh pill Forest Green V2, chế độ nhập chữ bảo toàn draft, giữ nguyên cơ chế ghi âm & Camera M5 |
| `apps/mobile/src/screens/HomeScreen.tsx` | Chỉnh sửa | Home Header mới (`BrandWordmark` + Avatar), `StatusBanner`, NetInfo offline detection, `quickLogLockRef` |
| `apps/mobile/App.tsx` | Chỉnh sửa | Bottom Navigation V2 (`AppIcon` 3 tab thật) & tách trạng thái `profileError` / `onRetryProfile` |
| `docs/design/v2/PHASE_3_WALKTHROUGH.md` | Tạo mới | Báo cáo triển khai & checklist nghiệm thu Phase 3 trên Samsung Galaxy S23 FE |

---

## 3. Đối Chiếu Home Thực Tế Với Reference 01 & Các Component Tái Sử Dụng

### 3.1 Thành phần tái sử dụng từ Phase 1 & Phase 2D.1
- **Design System V2 (`components/ui` + `theme`):** `CalorieRing`, `MacroProgressBar`, `SurfaceCard`, `StatusBanner`, `EmptyStateCard`, `COLORS`, `RADII`, `SPACE`, `SHADOWS`, `TYPOGRAPHY`, `FONT_SCALE_CAPS`, `TABULAR_NUMS`, `formatViNumber`, `formatVietnamFullDate`.
- **Illustration System V1 (`components/illustrations` + `assets`):** `BrandWordmark` (`variant="leaf"`), `EditorialIllustration` (`avatar_nature`, `hero_rice_terrace`), `FoodIllustration`, `CategoryIllustration`, `AppIcon` (`tab-home*`, `tab-pot*`, `tab-user*`, `mic`, `camera`, `keyboard`, `stop`, `plus`, `close`, `chevron-down`).

### 3.2 Khác biệt có chủ đích giữa Mockup Reference 01 và Ứng dụng Thực tế

| Hạng mục | Mockup Reference 01 | Triển khai thực tế Phase 3 | Lý do |
|---|---|---|---|
| Tên thương hiệu | In nhầm "LẶNG" | **LẠNG** (Wordmark biến thể B có lá trên chữ G) | Chuẩn chính tả thương hiệu & đã khóa ở 2D.1 |
| Nút Chuông thông báo & Icon Lịch | Hiện trên Header / Hero | **Không hiển thị** | M7 nhắc giờ ăn & v1.5 xem lịch sử ngày khác chưa triển khai — tránh nút chết |
| Liên kết `"Xem chi tiết >"` | Hiện góc phải Nhật ký | Thay bằng **số bữa thực tế (`N bữa`)** + chạm từng thẻ để mở rộng | Không tạo nút chết; giữ Progressive Disclosure |
| Khu vực **Ăn lại nhanh** | Không có trong mockup | **Giữ nguyên** giữa Hero và Nhật ký dạng thẻ ngang V2 | Bảo toàn yêu cầu lõi PRD F8 (< 1 giây, không gọi AI) |
| Nút **Camera** trong `CaptureBar` | Chỉ có Mic + Keyboard | **Giữ Camera cạnh Keyboard** (`[Mic] [...] [Camera] [Keyboard]`) | Quyết định **D03** — bảo toàn tính năng M5 Nhãn dinh dưỡng |
| **Bottom Navigation** | 4 tab (có Tủ đồ) | **3 tab thật** (`Hôm nay`, `Nồi của tôi`, `Cá nhân`) | Quyết định **D02** — không thêm tab Tủ đồ rỗng khi M6 chưa triển khai |
| Khi đang ghi âm | Mở `VoiceRecordingSheet` có waveform | Giữ **dải ghi âm nội tuyến trong `CaptureBar`** (`■` + đồng hồ + `Hủy`) | Khóa phạm vi Phase 3; `VoiceRecordingSheet` thuộc **Phase 4** |

---

## 4. Bằng Chứng Kiểm Thử Tự Động & Metro Bundler

| Hạng mục kiểm tra | Lệnh thực thi | Kết quả | Chi tiết |
|---|---|---|---|
| Đồng bộ shared contracts | `npm run sync:check` | **PASS** | `6 file(s) in sync across 2 targets.` |
| TypeScript strict (`shared` + `mobile`) | `npm run typecheck` | **PASS** | `0` lỗi sau khi chỉnh kiểu ref `TextInput` cho RN 0.88 |
| Unit tests logic dinh dưỡng & đơn vị | `npm run test:shared` | **PASS** | **27/27 tests**, 0 failures |
| Unit tests Design System V2 | `node --test apps/mobile/tests/designSystemV2.test.mjs` | **PASS** | **8/8 tests**, 0 failures |
| Unit tests Asset Registry & Resolver | `node --test apps/mobile/tests/illustrationSystem.test.mjs` | **PASS** | **7/7 tests** (42 file tồn tại, 80/80 `source_ref` 5/3/72, xung đột `source_ref`/state/name, Composite Dish Guard) |
| Unit tests Home Presentation V2 | `node --test apps/mobile/tests/homeRedesign.test.mjs` | **PASS** | **4/4 tests** (`0`, tiến độ, biên `+79/+80/+81 kcal`, thiếu profile, lỗi tải profile, `target=0`, số lớn, bữa 1/2/3+ món, Nồi, `ai_estimate`) |
| **Metro Bundler Android thực tế** | `npx expo export --platform android --output-dir <temp> --clear` (dọn thư mục tạm sau khi chạy) | **PASS** | `810 modules`, đóng gói đủ **42 file PNG**, `index-660ec193e4f2cdb8684eb7a4aa0ef845.hbc` (`2.845.326` bytes), xác nhận `@react-native-community/netinfo` bundle sạch, không đổi file native |

---

## 4.1 Phase 3 Final Refinement (Theo Screenshot Thực Tế Trên Samsung Galaxy S23 FE)

Sau khi chủ dự án kiểm chứng trực tiếp trên Samsung Galaxy S23 FE và chấp nhận định hướng tổng thể, các tinh chỉnh chính xác sau đã được áp dụng (không redesign lại Home, không đổi phong cách đã khóa):

1. **`QuickRepeatList.tsx` (Khắc phục cắt tên món & gram/kcal):**
   - Mở rộng bề ngang thẻ cuộn ngang từ `minWidth: 164, maxWidth: 204` lên **`minWidth: 212, maxWidth: 268`** (`minHeight: 62`, cột chữ `minWidth: 112`) để luôn hiển thị đầy đủ gram và kcal (vd `170g · 94 kcal`, `330g · 568 kcal`) mà không ép nhỏ chữ.
   - Cho phép tên món hiển thị tối đa **`2` dòng** (`numberOfLines={2}`). Giữ nguyên hình minh họa `32dp`, nút `+`, trạng thái loading và khóa chống double-tap.
2. **Nhật ký bữa ăn (`DaySummary.tsx` + `homePresentation.ts`):**
   - Cho phép dòng tóm tắt tên món hiển thị tối đa **`2` dòng** (`numberOfLines={2}`) để tên món dài (vd `"Thịt ba chỉ kho trứng vịt, Cơm trắng"`) hiển thị đầy đủ.
   - Tách riêng `itemSummaryNames` và `extraItemsLabel` (`+N món`) trong `MealCardPresentation`, render `+N món` bằng pill nhỏ `flexShrink: 0` ngay cạnh tên món để **`+2 món` không bao giờ bị mất bởi dấu `...`**.
   - Khóa `flexShrink: 0` trên cột tổng kcal (`mealRightCol`, `mealKcal`) để không bao giờ cắt số kcal hay đơn vị `kcal`.
3. **Sửa mapping Nồi `"Thịt ba chỉ kho trứng vịt"` → `pot_thit_kho_trung`:**
   - **Nguyên nhân thực tế:** `resolvePotIllustration` và Bước 3 của `resolveFoodIllustration` chỉ khớp cụm `'thit kho trung'`, nên chuỗi chuẩn hóa `'thit ba chi kho trung vit'` (có `'ba chi'` xen giữa) không khớp và rơi về `fallback_meal_bowl` ở cả dòng món lẫn thẻ bữa ăn.
   - **Khắc phục:** Bổ sung danh sách cụm từ chuẩn `THIT_KHO_TRUNG_PHRASES` dùng chung cho cả `resolvePotIllustration` và `resolveFoodIllustration` (`Thịt kho trứng`, `Thịt kho trứng vịt`, `Thịt ba chỉ kho trứng`, `Thịt ba chỉ kho trứng vịt`, và các biến thể `hột vịt` / `kho tàu` / `trứng cút`), vẫn dùng khớp ranh giới từ chính xác `hasAnyPhrase`, không nhận diện sai các món như `Thịt kho tiêu` hay món phức hợp khác. Bổ sung unit test ở cả `illustrationSystem.test.mjs` và `homeRedesign.test.mjs`.
4. **Xác minh chênh lệch `±1` làm tròn (2.175 vs 568 + 1.608; 117g vs 37 + 81g; 155g vs 51 + 103g):**
   - **Nguyên nhân đã kiểm chứng (`api.ts` + `packages/shared/src/nutrition.ts`):** DB lưu `meal_logs.total_kcal / protein / carb / fat` dạng số thập phân (`numeric`), hàm `sumNutrition()` cộng trực tiếp các giá trị gốc chưa làm tròn rồi mới làm tròn tổng ngày bằng `Math.round()` trên UI, trong khi mỗi bữa hiển thị làm tròn độc lập (`Math.round()`). Ví dụ: `567,6 + 1607,6 = 2175,2 → 2.175`, trong khi từng bữa hiện `568` và `1.608`.
   - **Kết luận:** Đây là sai khác làm tròn hiển thị độc lập bình thường, **không phải lỗi nghiệp vụ**. Giữ nguyên 100% công thức gốc, không tính lại tổng ngày từ số đã làm tròn.
5. **Xác minh biểu tượng bánh răng nổi màu xám trong screenshot:**
   - Đã rà soát toàn bộ mã nguồn (`git grep "settings" apps/mobile/src/`) — ứng dụng LẠNG **không render** bất kỳ nút bánh răng nổi nào trên `HomeScreen` hay `App.tsx`. Đây là overlay hệ thống/thiết bị (Android / Samsung One UI hoặc môi trường dev), không chỉnh sửa mã nguồn.

---

## 5. Ma Trận Trạng Thái Verified / Pending

- **VERIFIED (Automated + Metro Export — sau Phase 3 Final Refinement):**
  - Toàn bộ `sync:check`, `typecheck` strict, **46/46 unit tests** và **Metro Android export thực tế (`810 modules`, `42 assets`, `2.845.326` bytes)**.
  - Không phát sinh native dependency mới; không thay đổi file trong `supabase/` hay `packages/shared/`.
- **VERIFIED — Visual QA trên Samsung Galaxy S23 FE (Chủ dự án xác nhận sau Phase 3 Final Refinement):**
  - [x] Wordmark **LẠNG** (biến thể B có mầm lá), phụ đề và Avatar thiên nhiên tròn: **Đạt**.
  - [x] Phong cảnh Hero (`hero_rice_terrace`) hòa tự nhiên vào nền Warm Ivory `#F7F5EE`, không che chữ: **Đạt**.
  - [x] `CalorieRing` + bảng màu Warm Ivory / Forest Green / Macro + bố cục 2 cột chế độ mặc định: **Đạt**.
  - [x] `QuickRepeatList`: cải thiện bố cục và hiển thị đầy đủ gram/kcal trên các thẻ được quan sát: **Đạt**.
  - [x] Nhật ký bữa ăn: hiển thị tên món dài trên 2 dòng, huy hiệu `+N món` độc lập, Accordion mở rộng, và mapping `"Thịt ba chỉ kho trứng vịt"` → **`pot_thit_kho_trung`** ở cả thẻ bữa lẫn dòng chi tiết: **Đạt**.
  - [x] `CaptureBar` Forest Green ở trạng thái nghỉ và Bottom Navigation 3 tab (`Hôm nay`, `Nồi của tôi`, `Cá nhân`): **Đạt định hướng thiết kế** *(ghi chú nhỏ: phần nền active tab hơi vuông, lưu kiểm tra tinh chỉnh nếu cần ở **Phase 9**)*.
  - **Kết luận đóng Phase 3:** Chính thức đóng Phase 3 về mặt triển khai kỹ thuật & nghiệm thu định hướng thẩm mỹ; chuyển sang **Phase 4 — Voice Recording Redesign** (không mở thêm vòng redesign Home).
- **PENDING INTERACTION / REGRESSION QA — Bảo toàn nguyên vẹn cho các hạng mục chưa có bằng chứng kiểm thử trực tiếp trên S23 FE:**
  - [ ] Chạm Hero chuyển sang chế độ xem macro chi tiết (kiểm tra hiển thị `Đã nạp/Mục tiêu` & phần thiếu/vượt).
  - [ ] Thao tác `Ăn lại nhanh` 1 chạm & kiểm tra chống double-tap.
  - [ ] Chế độ nhập chữ `CaptureBar` (bảo toàn draft, bàn phím Android không lặp padding đáy), gửi lên `ConfirmationCard` & sửa/xóa món, mở Camera M5 và hủy quay lại Home.
  - [ ] Kiểm tra NetInfo cảnh báo offline thực tế (chế độ máy bay), điều hướng chạm Avatar & 3 tab (kiểm tra `ExpandChevron` trên `PotsScreen` / `PotCard`), nút Back Android.
- **PENDING — Bảo toàn nguyên vẹn từ Phase 1 (`PHASE_1_WALKTHROUGH.md`):**
  - Tương tác động `BottomSheetModal` (bàn phím, nút Back Android, khóa `busy=true`) khi tích hợp vào các màn hình Phase 4–7.
  - Regression toàn diện các màn hình `Pots`, `Profile`, `Voice`, `Confirmation`, `Camera/Label` ở các phase tương ứng và Phase 9.

---

## 6. Hướng Dẫn & Checklist Nghiệm Thu Trên Samsung Galaxy S23 FE

### Khởi chạy trên máy phát triển
```powershell
cd d:\code\AI\LANG\apps\mobile
npx expo start --dev-client
```
*(Thêm `--tunnel` nếu S23 FE không kết nối trực tiếp qua mạng LAN).*

### Checklist kiểm tra nhanh trên S23 FE (và chụp screenshot gửi lại)
1. **Hiển thị tổng thể Home (chụp screenshot 1 — trạng thái bình thường):**
   - Logo **LẠNG** biến thể B sắc nét, phụ đề gọn, Avatar tròn góc phải.
   - Tiêu đề `Hôm nay` + ngày tiếng Việt + phong cảnh ruộng bậc thang không che chữ.
   - `CalorieRing` cân đối với cột `Đã nạp` và 3 cột `Đạm / Tinh bột / Chất béo` (không cắt chữ tiếng Việt).
   - Chạm vùng Hero để kiểm tra chuyển qua lại 2 chế độ xem dinh dưỡng.
2. **Ăn lại nhanh:** Cuộn ngang danh sách, chạm 1 món để ghi nhanh (kiểm tra toast thành công, số kcal cập nhật, thử chạm nhanh liên tiếp xem có bị khóa an toàn không).
3. **Nhật ký bữa ăn (chụp screenshot 2 — mở rộng 1 bữa):**
   - Kiểm tra hình minh họa `48dp`, huy hiệu số món với bữa nhiều món, chạm mở rộng/thu gọn xem từng dòng món và tổng macro.
   - Cuộn xuống đáy danh sách xác nhận thẻ cuối không bị `CaptureBar` hay Bottom Navigation che.
4. **CaptureBar & 3 phương thức nhập (chụp screenshot 3 — chế độ nhập chữ có bàn phím):**
   - **Ghi âm:** Chạm vùng Mic/Ghi bữa ăn → đồng hồ chạy ổn định → thử `Hủy` và thử nói + bấm `■` gửi lên `ConfirmationCard` (kiểm tra sửa/xóa món trong `ConfirmationCard` và hủy quay lại Home).
   - **Nhập chữ:** Chạm icon Keyboard → gõ vài chữ → chạm `✕` thu gọn kiểm tra dòng `Nháp: ...` vẫn còn → mở lại Keyboard thấy chữ còn nguyên → gửi đi xác nhận mở `ConfirmationCard` và bàn phím không đẩy thừa khoảng trắng đáy.
   - **Camera M5:** Chạm icon Camera → mở `CameraCaptureModal` → hủy quay lại Home (nếu đang có draft chữ thì draft không bị mất).
5. **Điều hướng & Trạng thái:**
   - Chạm Avatar Header → chuyển sang tab `Cá nhân`; chuyển qua lại 3 tab `Hôm nay` / `Nồi của tôi` / `Cá nhân` (kiểm tra `ExpandChevron` trên `PotsScreen` & `PotCard` hiển thị gọn đẹp).
   - Bật chế độ máy bay để kiểm tra banner `"Không có kết nối mạng"` (tắt chế độ máy bay và kéo xuống làm mới).
   - Kiểm tra nút Back vật lý/cử chỉ Android và thử tăng cỡ chữ hệ thống (font scaling) nếu thuận tiện.
