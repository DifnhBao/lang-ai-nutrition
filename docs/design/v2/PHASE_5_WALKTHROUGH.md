# LẠNG UI/UX Redesign V2 — Phase 5 Walkthrough (`AI Confirmation Redesign`)

> **Nhánh checkpoint:** `feature/ui-ux-redesign-v2` tại `D:\code\AI\LANG`, từ baseline `8ede3af`.
> **Phase 5 — CLOSED — Owner Accepted (06/12/2026).** Chủ dự án trực tiếp kiểm thử V01–V03 trên Samsung Galaxy S23 FE và chấp nhận thiết kế, bố cục và tương tác của bản cuối.
> **Chuẩn thị giác đối chiếu:** Màn hình thứ ba trong [reference-01-core-experience.png](reference-01-core-experience.png) · [VISUAL_SPEC.md](VISUAL_SPEC.md) mục 4.3 & 13.
> **Khóa phạm vi (UI Scope Lock):** Không sửa `confirmation.ts`, logic dinh dưỡng, validation nghiệp vụ, AI/backend/DB/API, `BottomSheetModal.tsx`, `illustrationResolver.ts`, `assetRegistry.ts`, 58 ảnh nguồn / 82 PNG runtime, `KNOWN_ISSUES.md` hay `package.json` (0 native dependency mới).

---

## 1. Các Quyết Định Thiết Kế Đã Áp Dụng (D15–D18)

| Mã | Quyết định đã duyệt | Triển khai thực tế |
|---|---|---|
| **D15** | **Sticky Footer & Nút `Chỉnh chi tiết` (Phương án 1)** | Giữ 2 nút đáy theo Reference 01: CTA chính (`✓ Xác nhận bữa ăn` / `✓ Tạo Nồi mới`) + nút phụ (`Chỉnh chi tiết` ↔ `Thu gọn chi tiết`, icon `sliders`). Khi đóng hết hoặc mở 1 phần → mở toàn bộ các ngăn còn lại; khi tất cả đã mở → thu gọn toàn bộ. Vẫn cho mở/đóng từng dòng độc lập, giữ tự mở sẵn `ai_estimate`/`low_confidence`, không tự mở bàn phím hay nhảy vị trí cuộn, ẩn khi bàn phím mở / skeleton / empty state, và khóa khi `saving=true`. |
| **D16** | **Thẻ `Tổng dinh dưỡng` & Tỷ trọng năng lượng (Phương án 1)** | Tái sử dụng `SurfaceCard variant="subtle"` + `MacroProgressBar` (`showDot`, màu semantic Đạm/Tinh bột/Chất béo bất biến). **Tổng kcal chính luôn lấy từ `totals.kcal` (`sumNutrition`)**, không ghi đè bằng 4–4–9. Ba thanh hiển thị **tỷ trọng năng lượng thật** (`P×4`, `C×4`, `F×9` trên tổng năng lượng quy đổi 3 macro) kèm nhãn ngắn `"Tỷ trọng năng lượng"` và tỷ lệ `%` tabular; an toàn khi tổng = 0 / `NaN` / `Infinity`. Tự thu gọn thành 1 dòng gọn (`629 kcal · Đạm 32g · TB 82g · Béo 18g`) khi bàn phím Android mở. |
| **D17** | **Hiển thị lỗi lưu RPC ngay trong `ConfirmationCard` (Phương án 1)** | Thêm state `confirmSaveError` tách biệt hoàn toàn tại `HomeScreen` (không truyền `errorMsg` không liên quan từ Home) và prop tùy chọn `saveError` / `onClearSaveError` vào `ConfirmationCard`. Hiển thị bằng `StatusBanner variant="error"` **ghim ngay đầu Sticky Footer** (không bị che ngoài vùng cuộn), giữ nguyên toàn bộ draft/edit để người dùng retry thủ công, tự xóa khi chỉnh sửa, thử lại, hủy hoặc mở phiên Confirmation mới. Không tự retry, không đổi `commitMealRpc` / `commitPotRpc`. |
| **D18** | **Stepper nhanh trên mặt gọn từng dòng + Responsive (Phương án 1)** | Đưa stepper nhanh `[ − \| giá trị \| + ]` ra mặt gọn bám đúng quy tắc hiện hành: món thường `±50g` (min `10g`), dầu gợi ý `±5g` (min `1g`), Nồi chưa cân chín `±5%` (min `5%`), Nồi đã cân chín `±50g` (min `10g`). Chạm giá trị giữa hoặc vùng thông tin / icon `✎` để mở ngăn chi tiết (chứa `TextInput decimal-pad`, chip `1/2`, `1/3`, `1/4 nồi`, nguồn tiếng Việt, tối đa 3 candidates và nút `Xóa món`, không lặp nút `−50/+50` thừa). Trên màn hẹp `< 375dp` hoặc `fontScale > 1.15`, stepper tự xuống hàng riêng; tách khỏi `<Pressable>` cha để không bấm nhầm đóng/mở dòng. |

---

## 2. Đối Chiếu Functional Preservation Matrix (24 Hạng Mục)

| # | Chức năng | Trạng thái sau Phase 5 | Ghi chú xác minh trong mã nguồn |
|---|---|---|---|
| 1 | Skeleton loading (Text parse) | **Bảo toàn** | `ConfirmationCard.tsx`: tiêu đề `"Đang phân tích..."`, khung skeleton ấm V2, pulse `useNativeDriver: true` + `isInteraction: false` + tôn trọng Reduce Motion, vẫn cho hủy giữa chừng. |
| 2 | Hiển thị Transcript thật | **Bảo toàn** | Chỉ render hộp trích dẫn khi `displayParse?.transcript` có dữ liệu thật (`numberOfLines={3}`), 0 transcript giả. |
| 3 | Meal intent (`meal` / `eat_from_pot`) | **Bảo toàn** | Header `"Đã phân tích bữa ăn"`, pill `"Ăn từ Nồi"` khi `hasPotItem`, CTA `"Xác nhận bữa ăn"`, giữ nguyên `onSave({ items, transcript, wasEdited })`. |
| 4 | Cook intent (`cook`), Tên Nồi & Số suất | **Bảo toàn** | Header `"Tạo Nồi mới"` + pill `"Nấu mẻ"`, 2 ô `TextInput` (`Tên Nồi` + `Số suất` `decimal-pad`), CTA `"Tạo Nồi mới"`, giữ nguyên validation & `onSavePot`. |
| 5 | Chỉnh sửa tên thực phẩm tự do | **Not Implemented** | Không tự thêm nghiệp vụ ngoài phạm vi. |
| 6 | Chọn candidate thay thế (tối đa 3) | **Bảo toàn** | Hiển thị tối đa 3 chip (`candidates.slice(0, 3)`) trong ngăn chi tiết khi `candidates.length > 1 \|\| isAiEstimate`; gọi `selectItemCandidate` từ `confirmation.ts`. |
| 7 | Chỉnh gram & Stepper nhanh | **Bảo toàn + V2 (D18)** | Giữ `±50g` (min `10g`), `±5g` dầu (min `1g`), `TextInput decimal-pad` hỗ trợ dấu phẩy `,` qua `updateItemGrams`. |
| 8 | Thay đổi đơn vị tùy ý | **Not Implemented** | Không tự thêm nghiệp vụ ngoài phạm vi. |
| 9 | Ăn từ Nồi (`eat_from_pot`) | **Bảo toàn** | Giữ badge `"Từ Nồi"`, stepper `±5%` (chưa cân) hoặc `±50g` (đã cân chín), chip `1/2`, `1/3`, `1/4 nồi`, và ô nhập gram chín. |
| 10 | Chuyển trạng thái Sống / Chín | **Bảo toàn** | Pill 1 chạm `Sống ⇄` / `Chín ⇄` (`hitSlop` đạt vùng chạm `≥ 44dp`, `e.stopPropagation()`), gọi `toggleItemState`. |
| 11 | Hiển thị nguồn thực phẩm | **Bảo toàn + Nâng cấp hiển thị** | Tiếng Việt đời thường trong ngăn chi tiết, phân biệt rõ 4 nguồn (Cơ sở dữ liệu dinh dưỡng / Nhãn sản phẩm / Món riêng / AI ước tính), 0 thuật ngữ nội bộ `vn_fct`/`usda`. |
| 12 | Cờ `ai_estimate` | **Bảo toàn** | Nền `COLORS.warningSoft`, huy hiệu `✦ AI ước tính`, tự mở sẵn ngăn chi tiết khi nhận kết quả mới. |
| 13 | Cờ `oil_suggestion` & nút Bỏ 1 chạm | **Bảo toàn** | Huy hiệu `"Dầu gợi ý"`, bước `±5g`, nút 1 chạm `"Bỏ dầu"` ngay trên mặt gọn khi chưa mở rộng, bảo toàn cờ `oilEdited`. |
| 14 | Cảnh báo `low_confidence` & `questions[0]` | **Bảo toàn** | Tự mở sẵn dòng `low_confidence` + pill `"Chọn lại món"`/`"Chọn lại phần nồi"`; câu hỏi làm rõ hiển thị bằng `StatusBanner variant="info"`. |
| 15 | Phân rã món ghép & `+ Món riêng` | **Bảo toàn** | `SurfaceCard` riêng cho từng nhóm `Phân rã: {dishName}` + tổng kcal nhóm + nút `+ Món riêng` / `✓ Đã lưu riêng` + khóa khi đang lưu. |
| 16 | Thêm thực phẩm mới trong Confirmation | **Not Implemented** | Không tự thêm nghiệp vụ ngoài phạm vi. |
| 17 | Xóa thực phẩm | **Bảo toàn** | Nút `"Xóa món"` (`dangerSoft`) trong ngăn chi tiết + `"Bỏ dầu"` 1 chạm; xóa hết chuyển sang `EmptyStateCard` & khóa nút CTA. |
| 18 | Chỉnh chi tiết (Progressive Disclosure) | **Bảo toàn + V2 (D15)** | Mở/đóng từng dòng độc lập + nút phụ `Chỉnh chi tiết` / `Thu gọn chi tiết` ở footer. |
| 19 | Tổng dinh dưỡng sống | **Bảo toàn + V2 (D16)** | Tổng kcal lấy trực tiếp từ `sumNutrition`, 3 cột macro có tỷ trọng năng lượng + `%`, thu gọn 1 dòng khi mở bàn phím. |
| 20 | Xác nhận & Lưu bữa ăn / Tạo Nồi | **Bảo toàn** | Giữ nguyên validation hiện hành, `toCommitMealItems`, `toCommitPotIngredients`, thêm guard đồng bộ chống double-submit. |
| 21 | Hủy / Đóng & Back Android | **Bảo toàn** | Nút `✕` `44×44dp`, chạm backdrop, Back phần cứng Android qua `BottomSheetModal`; giữ snapshot nội dung trong 190ms đóng để không flash rỗng. |
| 22 | Trạng thái đang lưu (`saving`) | **Bảo toàn + Gia cố** | `BottomSheetModal busy={saving}`, `PrimaryButton loading={saving}`, khóa toàn bộ stepper, pill state, candidate, input, xóa món và nút `+ Món riêng`. |
| 23 | Lỗi lưu RPC & Retry | **Bảo toàn + V2 (D17)** | Banner lỗi riêng của Confirmation hiển thị ngay trong Sticky Footer; giữ nguyên chỉnh sửa để bấm Lưu retry thủ công. |
| 24 | Nút “Đưa vào bộ eval” | **Not Implemented (M7)** | Không tạo nút giả. |

---

## 3. Danh Sách File Thực Tế Đã Thay Đổi & Kiểm Tra UI Scope Lock

### 3.1 File tạo mới / chỉnh sửa
| File | Loại | Vai trò |
|---|---|---|
| `apps/mobile/src/lib/confirmationPresentation.ts` | Tạo mới | Pure TS view-model (0 import `react-native`): tiêu đề/CTA theo intent, nhãn nguồn tiếng Việt, tỷ trọng năng lượng 4–4–9 (giữ nguyên `totals.kcal`), cấu hình stepper, gom nhóm `DisplayBlock`, state máy nút `Chỉnh chi tiết`, guard submit đồng bộ & quyết định snapshot phiên |
| `apps/mobile/src/components/ConfirmationItemRow.tsx` | Tạo mới | Component `React.memo` cho từng dòng thực phẩm chuẩn V2: `FoodIllustration` `48dp`, stepper nhanh responsive (tự xuống dòng trên `< 375dp` / `fontScale > 1.15`), pill `Sống ⇄ / Chín ⇄`, cờ cảnh báo, nút `Bỏ dầu` 1 chạm & ngăn chỉnh chi tiết |
| `apps/mobile/src/components/ConfirmationNutritionSummary.tsx` | Tạo mới | Component `React.memo` cho thẻ `Tổng dinh dưỡng` (`SurfaceCard subtle` + `MacroProgressBar` + nhãn `"Tỷ trọng năng lượng"` + `%`), có chế độ `compact` 1 dòng khi mở bàn phím |
| `apps/mobile/src/components/ConfirmationCard.tsx` | Chỉnh sửa | Chuyển sang `BottomSheetModal` V2 (`maxHeight="88%"`, `botanical_sprig`, `sparkles`, `onDismissed`), giữ snapshot nội dung trong 190ms đóng, cuộn nhẹ tới `TextInput` đang focus khi mở bàn phím, guard đồng bộ chống double-submit, tích hợp `saveError` (D17) & nút `Chỉnh chi tiết` (D15) |
| `apps/mobile/src/screens/HomeScreen.tsx` | Chỉnh sửa tối thiểu | Chỉ bổ sung `confirmSaveError` tách biệt (D17), `confirmSheetMounted` + `handleConfirmSheetDismissed` chống chồng modal với Voice/Camera/Text và `confirmSubmitLockRef` chống gửi trùng đồng bộ; **0 thay đổi giao diện Home / Voice** |
| `apps/mobile/src/screens/DesignSystemPreviewScreen.tsx` | Chỉnh sửa (`__DEV__` only) | Bổ sung **Mục 10 — Phase 5 AI Confirmation V2** mở trực tiếp component production `ConfirmationCard` với 10 fixture cục bộ (0 gọi API/DB) |
| `apps/mobile/tests/confirmationV2.test.mjs` | Tạo mới | 10 unit test thuần TS kiểm thử hành vi trình bày, 4–4–9, giá trị 0/không hợp lệ, nhãn nguồn, stepper, D15 expand/collapse, nhóm phân rã, minh họa Sống/Chín/D11, busy lock, double-submit và modal lifecycle |
| `docs/design/v2/PHASE_5_WALKTHROUGH.md` | Tạo mới | Hồ sơ bàn giao kỹ thuật & checklist nghiệm thu Phase 5 trên S23 FE |

### 3.2 Xác minh UI Scope Lock (100% bất biến)
- `apps/mobile/src/lib/confirmation.ts`, `api.ts`, `audio.ts`, `useVoiceRecorder.ts`, `voiceRecorderMachine.ts`: **Không thay đổi**.
- `apps/mobile/src/components/ui/BottomSheetModal.tsx`, `bottomSheetLifecycle.ts`, `PrimaryButton.tsx`, `SurfaceCard.tsx`, `MacroProgressBar.tsx`, `StatusBanner.tsx`, `tokens.ts`, `typography.ts`, `formatters.ts`: **Không thay đổi**.
- `DaySummary.tsx`, `QuickRepeatList.tsx`, `CaptureBar.tsx`, `VoiceRecordingSheet.tsx`, `VoiceWaveform.tsx`, `PotsScreen.tsx`, `ProfileScreen.tsx`: **Không thay đổi**.
- `assetRegistry.ts`, `illustrationResolver.ts`, `FoodIllustration.tsx`, `EditorialIllustration.tsx`, `AppIcon.tsx`: **Không thay đổi**.
- `packages/shared/**`, `apps/mobile/src/shared/**`, `supabase/**`, `tools/**`, `package.json`, `docs/design/v2/problems/KNOWN_ISSUES.md`, workspace `D:\code\AI\LANG-main`: **Không thay đổi**.

---

## 4. Mô Tả Bố Cục UI Đã Triển Khai

1. **Container (`BottomSheetModal` V2):** Nền Warm Ivory `#F7F5EE`, `RADII.sheet = 28`, `maxHeight="88%"`, backdrop fade `220/180ms` + sheet slide `240/190ms` trên `useNativeDriver: true`, tôn trọng Reduce Motion (`90ms`), nút đóng `✕` (`44×44dp`) nổi tại `zIndex: 1` trên cành lá `botanical_sprig` (`68×68dp`, `pointerEvents="none"`, `zIndex: 0`).
2. **Header:** Icon `sparkles` (`20dp`) + tiêu đề (`Đã phân tích bữa ăn` / `Tạo Nồi mới` / `Đang phân tích...`) + phụ đề ngắn 1 dòng.
3. **ScrollView độc lập (ở giữa):**
   - Pill ngữ cảnh (`Nấu mẻ` / `Ăn từ Nồi`) và hộp trích dẫn `transcript` thật khi có.
   - Cụm 2 ô nhập `Tên Nồi` + `Số suất` (`minHeight: 44dp`) khi `intent === 'cook'`.
   - `StatusBanner variant="info"` cho `questions[0]` nếu có.
   - Các món thường liên tiếp gom trong một `SurfaceCard` (`#FCFBF7`, viền `#E5E1D5`, phân cách bằng `#EAE6DA`) bám sát Reference 01; nhóm phân rã hiển thị trong `SurfaceCard` riêng có header `sageSoft` kèm nút `+ Món riêng`.
   - Khi focus `TextInput` (Tên Nồi, Số suất hoặc khối lượng gram), tính cộng dồn `offset khối + offset dòng` trong `ScrollView` và cuộn nhẹ `scrollTo` để ô đang nhập không bị che bởi bàn phím.
4. **Sticky Footer (luôn hiển thị, không bị danh sách dài che):**
   - `StatusBanner variant="error"` (nếu có `validationErr` hoặc `saveError`) ghim ngay trên cùng footer.
   - `ConfirmationNutritionSummary` (đầy đủ 3 cột macro + `%` khi đóng bàn phím; thu gọn còn 1 dòng khi mở bàn phím).
   - `PrimaryButton variant="primary" size="lg" pill` (`✓ Xác nhận bữa ăn` / `✓ Tạo Nồi mới`).
   - `PrimaryButton variant="secondary" size="md" pill` (`Chỉnh chi tiết` / `Thu gọn chi tiết`, tự ẩn khi mở bàn phím / skeleton / empty state).

---

## 5. Phase 5C Final Visual Refinement (Owner Feedback — V01, V02, V03)

Sau khi Chủ dự án trực tiếp kiểm thử trên **Samsung Galaxy S23 FE** và chấp nhận bố cục tổng thể cùng toàn bộ tương tác của AI Confirmation V2, 3 tinh chỉnh cuối đã được triển khai gọn trong phạm vi UI thuần:

| Mã | Hiện tượng / Yêu cầu | Giải pháp đã triển khai | File thay đổi |
|---|---|---|---|
| **V01** | Dòng macro trên mặt gọn bị cắt chữ (`Đạm 10g · TB 102g · Bé...`) khi đặt bên trái stepper với `numberOfLines={1}` | Chuyển dải macro ra hàng riêng (`macroStrip`, `paddingLeft: 58`, `flexDirection: 'row'`, `flexWrap: 'wrap'`) ngay dưới `mainRow` để tận dụng toàn bộ bề ngang hàng thực phẩm (gồm khoảng dưới stepper), giữ nguyên `fontSize: 11.5`, không giảm vùng chạm stepper, vẫn bấm được để mở/đóng ngăn chi tiết và không cắt chữ khi số lớn hoặc `fontScale` cao. | `ConfirmationItemRow.tsx` |
| **V02** | Chưa có nhãn đếm nhanh số lượng thực phẩm ngay trước danh sách | Thêm helper `buildConfirmationItemCountLabel` và nhãn gọn `Thực phẩm — {N} món` (chế độ bữa ăn) / `Nguyên liệu — {N} món` (chế độ `cook`) ngay trước danh sách trong `ScrollView`; lấy từ `items.length` (không đếm trùng nhóm phân rã & dòng con), tự cập nhật khi xóa món/đổi phiên, tự ẩn trong skeleton và empty state, không thêm `SurfaceCard` riêng. | `confirmationPresentation.ts`, `ConfirmationCard.tsx` |
| **V03** | Khi đảo trạng thái `Chín ⇄` → `Sống` trên món có tên chứa từ khóa chín (`Ức gà luộc`, `Thịt ba chỉ chín`, `Rau muống luộc`), `confirmation.ts` giữ nguyên `display_name` nên resolver toàn cục vẫn trả ảnh chín | Bổ sung `resolveConfirmationItemIllustration` trong `confirmationPresentation.ts` (nhận resolver toàn cục qua DI — **không sửa** `illustrationResolver.ts` hay `assetRegistry.ts`, **không sửa** `display_name`/payload). Dựa trên kết quả đã qua toàn bộ Composite Dish Guard, Pot resolver, Label & D11, ưu tiên trạng thái `raw`/`cooked` người dùng đang chọn cho các cặp ảnh sống/chín đã xác minh (`ức gà`, `đùi/cánh gà`, `ba chỉ`, `nạc heo`, `thịt bò`, `rau lá`, `cơm/gạo`) và giữ fallback an toàn D11.2/D11.3 (`Tôm luộc` → `raw` trả `fallback_protein_group`, `Cá hồi áp chảo` giữ `fallback_protein_group`). Pill `[Sống ⇄ / Chín ⇄]` vẫn luôn hiển thị rõ ràng. | `confirmationPresentation.ts`, `ConfirmationItemRow.tsx` |

- **10 trường hợp V03 đã kiểm chứng tự động trong `confirmationV2.test.mjs`:**
  1. `Ức gà phi lê` (`raw` ↔ `cooked`) → `ing_chicken_breast` ↔ `ing_chicken_breast_cooked`.
  2. `Ức gà luộc` chuyển `raw` → `ing_chicken_breast` (trong khi global `resolveFoodIllustration` vẫn giữ nguyên `ing_chicken_breast_cooked`).
  3. `Thịt ba chỉ chín` chuyển `raw` → `ing_pork_belly`; `Thịt nạc vai heo chín` chuyển `raw` → `ing_pork_lean`.
  4. `Rau muống luộc` chuyển `raw` → `ing_leafy_greens`; `Rau muống sống` chuyển `cooked` → `ing_leafy_greens_boiled`.
  5. `Cá hồi áp chảo` (`cooked`/`raw`) → `fallback_protein_group` (D11.3); `Tôm luộc` chuyển `raw` → `fallback_protein_group` (D11.2).
  6. `Cơm trắng` (`cooked`/`raw`) & `Gạo tẻ` (`raw`/`cooked`) → đảo chiều nhất quán `ing_white_rice` ↔ `ing_rice_grain`.
  7. Món Nồi (`Thịt ba chỉ kho trứng vịt`, `Cá kho tộ`) → `pot_thit_kho_trung`, `pot_ca_kho_to`.
  8. Món ghép & Composite Dish Guard (`Canh gà`, `Mì tôm`, `Salad ức gà`, `Bún bò Huế`) → bảo toàn 100%.
  9. `AI estimate` (`xúc xích`) → `fallback_meal_bowl`.
  10. Sản phẩm đóng gói & nhãn M5 (`source='label'`, `Whey protein`, `Sữa tươi không đường`) → bảo toàn 100%.

---

## 6. Kết quả kiểm thử, Metro và SHA-256 do Antigravity ghi nhận

Kết quả chạy lại trên bản bàn giao cuối của Codex nằm ở mục 11.

*(Phân biệt trung thực: đây là bằng chứng **Static check**, **Pure TS unit test**, **SHA-256 asset check** và **Metro Android bundler export** — **CHƯA** thay thế kiểm chứng trực quan và tương tác trực tiếp trên Samsung Galaxy S23 FE.)*

| Hạng mục | Lệnh thực thi | Kết quả | Chi tiết |
|---|---|---|---|
| Shared contract sync | `npm run sync:check` | **PASS** | `6 file(s) in sync across 2 targets.` |
| TypeScript strict (`shared` + `mobile`) | `npm run typecheck` | **PASS** | `0` lỗi |
| Shared nutrition & units | `npm run test:shared` | **PASS** | **27/27 tests** (`8 suites`, 0 failures) |
| Design System V2 | `node --test apps/mobile/tests/designSystemV2.test.mjs` | **PASS** | **8/8 tests**, 0 failures |
| Illustration System (82 PNG & D11/D12) | `node --test apps/mobile/tests/illustrationSystem.test.mjs` | **PASS** | **7/7 tests**, 0 failures |
| Home Presentation V2 | `node --test apps/mobile/tests/homeRedesign.test.mjs` | **PASS** | **4/4 tests**, 0 failures |
| Voice Metering & State Machine | `node --test apps/mobile/tests/voiceRecordingV2.test.mjs` | **PASS** | **8/8 tests**, 0 failures |
| BottomSheet Motion Lifecycle | `node --test apps/mobile/tests/bottomSheetMotion.test.mjs` | **PASS** | **7/7 tests**, 0 failures |
| **Phase 5 Confirmation V2 (mới + V02/V03)** | `node --test apps/mobile/tests/confirmationV2.test.mjs` | **PASS** | **11/11 tests**, 0 failures (gồm V02 item count & đủ 10 ca V03) |
| **Tổng unit tests** | — | **PASS** | **72/72 tests PASS** (bảo toàn 100% **71/71** baseline + **1** test mới V02 + cập nhật 10 ca V03) |
| **Metro Android Export** | `npx expo export --platform android --output-dir <temp> --clear` (đã dọn `<temp>`) | **PASS** | `859 modules`, đóng gói đủ **`82` PNG assets** (`metadata.json` xác nhận `82`), `index-2e980c114cec5cb1b9c0cb4367c1982c.hbc` (`2.943.377 bytes` / `2.9MB`), `EXIT=0`, không đổi native |
| **SHA-256 — 58 ảnh nguồn** | `docs/design/v2/{samples,raw_p1}` (`-Recurse`) | **PASS** | `58/58` file · `DIFF=0`, `UNTRACKED=0` · Aggregate SHA-256: `81abd05250c74c7b6f4733adf6c406cf3ef600a073701596cf2e2e5aa6f47609` |
| **SHA-256 — 82 PNG runtime** | `apps/mobile/assets/illustrations/` (`-Recurse`) | **PASS** | `82/82` file · `DIFF=0`, `UNTRACKED=0` · Aggregate SHA-256: `d6d304bfb59839c5b273572280d3abdc3ce80b1eef549fc6ce40f322af218091` |

*(Ghi chú môi trường: Không chạy emulator Android trong workspace hiện tại nên chưa có ảnh chụp màn hình runtime; không tạo ảnh AI giả làm screenshot.)*

---

## 7. Hướng Dẫn Mở Prototype Phase 5 (Mục 10) & Giới Hạn

```powershell
cd D:\code\AI\LANG\apps\mobile
npx expo start --dev-client
```

1. Trên **Samsung Galaxy S23 FE**, mở ứng dụng LẠNG → tab **Cá nhân** → **Kiểm tra kết nối** → **Prototype UI V2** (chỉ hiện trong `__DEV__`).
2. Cuộn xuống **Mục 10 — Phase 5 — AI Confirmation V2 (10 kịch bản kiểm chứng)**.
3. Chạm lần lượt 10 kịch bản (dùng chính component `ConfirmationCard` production với dữ liệu cục bộ, **không gọi `/parse` và không ghi DB thật**):
   1. Bữa ăn thường (4 món) · 2. Danh sách dài (7 món) & tên dài · 3. AI ước tính + Candidates + Câu hỏi + D11 · 4. Dầu gợi ý · 5. Phân rã món ghép & `+ Món riêng` · 6. Ăn từ Nồi (tỷ lệ & gram chín) · 7. Nấu Nồi (`cook`) · 8. Skeleton loading · 9. Empty state · 10. Save Error & Busy Lock (lần bấm Lưu đầu giữ `saving` 1,4s rồi mô phỏng lỗi ngay trong sheet; lần bấm thứ 2 mô phỏng lưu thành công).

**Giới hạn trung thực của Prototype (cần kiểm chứng thêm trên luồng production thật tại Home):**
- Handoff thực tế `VoiceRecordingSheet` → `ConfirmationCard` và `ConfirmationCard` → mở ngay Mic/Camera.
- Phản hồi lỗi mạng thật từ `commitMealRpc` / `commitPotRpc` và cập nhật lại `HomeScreen` / `PotsScreen` sau khi lưu.
- Phản hồi `/parse` thật cho văn bản (skeleton → danh sách món) và hủy giữa chừng trong lúc đang phân tích.

---

## 8. Checklist QA mở rộng trên Samsung Galaxy S23 FE (PENDING)

Kết quả nghiệm thu bản cuối được ghi ở mục 12. Các ca QA mở rộng dưới đây giữ trạng thái trước đó ở mức từng ca.

- [ ] **Visual Quality:** Đối chiếu trực tiếp với màn hình thứ 3 trong [reference-01-core-experience.png](reference-01-core-experience.png) (Warm Ivory `#F7F5EE`, `sparkles`, `Đã phân tích bữa ăn`, `botanical_sprig` không che nút `✕`, thẻ danh sách `#FCFBF7`, thẻ `Tổng dinh dưỡng` `#EFECE2` có nhãn `"Tỷ trọng năng lượng"` & `%`, nút Forest Green `#214E39` + `Chỉnh chi tiết`).
- [ ] **Layout & Scrolling:** Kiểm tra danh sách 1, 4 và 7 món (tên dài 2 dòng), cuộn độc lập không che Sticky Footer.
- [ ] **Responsive & Font Scaling:** Kiểm tra tăng cỡ chữ hệ thống (stepper tự tách xuống hàng riêng, không cắt chữ tiếng Việt, vùng chạm `≥ 44×44dp`, không bấm nhầm).
- [ ] **Food Illustration & Raw/Cooked:** Ảnh `48dp` sắc nét (`fadeDuration={0}`), đổi `Sống ⇄` ↔ `Chín ⇄` bằng 1 chạm cập nhật kcal ngay; kiểm tra ca D11 `Cá hồi áp chảo`.
- [ ] **Quantity & D15 Toggle:** Stepper `±50g`, dầu `±5g` + `Bỏ dầu` 1 chạm, nhập số thập phân `,` trong ngăn chi tiết, xóa món; thử `Chỉnh chi tiết` ↔ `Thu gọn chi tiết` (không tự mở bàn phím, không nhảy vị trí cuộn).
- [ ] **Candidate, Decomposed, Pot & Cook:** Chọn 1 trong 3 ứng viên (đổi tên/ảnh/nguồn/kcal), `+ Món riêng` → `✓ Đã lưu riêng`, `1/2`, `1/3`, `1/4 nồi` + gram chín, tạo Nồi mới + validation Tên Nồi / Số suất.
- [ ] **Keyboard & Safe Area:** Focus `TextInput` (Tên Nồi, Số suất, gram dòng cuối danh sách dài) → footer tự thu gọn còn 1 dòng + CTA chính, `TextInput` đang focus nằm trong vùng nhìn thấy, nút CTA không dính sát thanh cử chỉ Android.
- [ ] **Error, Busy & Back:** Kiểm tra kịch bản #10 và thử tắt mạng thật ở Home → lỗi hiện ngay trong Sticky Footer, giữ nguyên chỉnh sửa, khóa Back/backdrop/controls trong lúc `saving`, bật mạng bấm retry thành công.
- [ ] **Voice → Confirmation Handoff & Home Regression:** Nói bữa ăn thật ở Home → `VoiceRecordingSheet` đóng trọn vẹn rồi `ConfirmationCard` mở; đóng Confirmation bấm ngay Mic/Camera không kẹt backdrop; Home (`DaySummary`, `QuickRepeatList`, `CaptureBar`) không hồi quy.
- [ ] **Motion & Reduce Motion:** Đóng sheet không nháy empty state trong 190ms trượt xuống; bật Reduce Motion Android kiểm tra fade nhanh & tắt pulse skeleton *(không tuyên bố 60 FPS khi chưa đo)*.

---

## 9. Vấn Đề Ngoài Phạm Vi & Bảo Toàn Toàn Bộ Mục Pending QA

- **Known Issues ngoài phạm vi UI:** Bảo toàn nguyên vẹn `LANG-KI-001` đến `LANG-KI-006` trong [KNOWN_ISSUES.md](problems/KNOWN_ISSUES.md) (không sửa, không tự đóng).
- **Bảo toàn nguyên vẹn các mục Pending QA từ Phase 1–4 & Performance Polish:**
  - **Phase 1:** Tương tác `BottomSheetModal` trên các màn hình Phase 6–7 và regression toàn app Phase 9.
  - **Phase 3:** Chế độ macro chi tiết, `Ăn lại nhanh` double-tap, Camera M5, NetInfo offline, `ExpandChevron` trên `PotsScreen` / `PotCard`, ghi chú active tab Phase 9.
  - **Phase 4 & Performance Polish:** Đo benchmark số liệu FPS chính thức (Dev vs. Release), native metering theo mức âm lượng, rapid open/close, Reduce Motion, và toàn bộ checklist tương tác Phase 4 trên Samsung Galaxy S23 FE.

---

## 10. Trạng thái Git trước khi tiếp quản

- **Workspace:** `D:\code\AI\LANG` · **Branch:** `feature/ui-ux-redesign-v2` (từ baseline `8ede3af`).
- **Workspace kỹ thuật `D:\code\AI\LANG-main` (`main`):** Không chạm bất kỳ file nào.
- **Thao tác Git:** Chưa commit, chưa push, chưa merge/rebase/reset/stash.
- **Trạng thái tại thời điểm đó:** **`Phase 5 — Final Refinement Complete, Pending Owner Final Acceptance`**.

## 11. Tiếp quản Antigravity → Codex ngày 06/12/2026

**Phản hồi của chủ dự án.** Chủ dự án đã thử bản 5B–5C trên Galaxy S23 FE và chấp nhận thiết kế cùng các thao tác của bản đó. Ba tinh chỉnh cuối đang chờ nghiệm thu trên điện thoại. Checklist ở mục 8 lưu lại phạm vi QA lịch sử.

**Hiện trạng khi nhận.** Cả 8 tệp ở mục 3.1 đã có tại `D:\code\AI\LANG`. Ba tệp tracked có thay đổi là ConfirmationCard, HomeScreen và DesignSystemPreviewScreen. Năm tệp mới của Phase 5 cùng hồ sơ `LANG_CODEX_HANDOFF.md` vẫn untracked. Index trống. Báo cáo 5B–5C ghi 71 test. Bản nhận thực tế đã có cả V01–V03 và đạt 72/72 trước khi Codex sửa (27 shared, 45 mobile, gồm test đếm món V02).

| Mục | Kết quả đối chiếu và thay đổi trong phiên |
|---|---|
| V01 · Dòng macro | ConfirmationItemRow đã đặt Đạm, TB, Béo ở hàng riêng có thể xuống dòng. Codex bổ sung test cấu trúc TSX để phát hiện việc giới hạn dòng hoặc co chữ trở lại. Việc đọc đủ giá trị ở 360dp và cỡ chữ lớn vẫn cần kiểm tra trực quan. |
| V02 · Đếm món | ConfirmationCard lấy số dòng thực phẩm đang chỉnh từ `items.length`. Mỗi nguyên liệu phân rã được tính một lần, tiêu đề nhóm chỉ dùng để trình bày. Xóa món cập nhật cùng danh sách, mở phiên mới thay danh sách. Nhãn đổi sang “Nguyên liệu” khi nấu và ẩn lúc đang phân tích hoặc danh sách trống. Mã và test đã có khi nhận. |
| V03 · Hình Sống/Chín | Mười nhóm tình huống ở mục 5 đã có test. Codex tái hiện thêm lỗi với “Trứng gà ốp la” trong bộ 80 thực phẩm. Khi chọn Sống, lớp trình bày vẫn trả ảnh chiên. Codex áp dụng cặp ảnh trứng đã duyệt trong Asset Manifest và thêm test Chín → Sống → Chín với cùng tên hiển thị. Test mới tái hiện lỗi trước bản sửa và đạt sau bản sửa. |

**Tệp Codex chỉnh trong phiên.** `apps/mobile/src/lib/confirmationPresentation.ts` (ánh xạ ảnh trứng), `apps/mobile/tests/confirmationV2.test.mjs` (2 test) và walkthrough này. Đối chiếu diff, index và danh sách untracked cuối phiên cho cùng 9 đường dẫn như lúc nhận. Toàn bộ phần chỉnh production của Codex nằm trong hàm chọn ảnh của Confirmation.

### Kiểm chứng trên bản cuối

| Kiểm tra | Kết quả |
|---|---|
| `npm run sync:check` và `npm run typecheck` tại gốc | Đạt. Sáu tệp shared đồng bộ ở hai đích. TypeScript strict của shared và mobile đạt. |
| `deno check --frozen parse/index.ts match/index.ts` trong `supabase/functions` | Đạt cho cả hai Edge Function. |
| `npm run test:shared` | 27/27 đạt. |
| `node --test apps/mobile/tests/*.test.mjs` | 47/47 đạt, 0 bỏ qua. Design System 8, Illustration 7, Home 4, Voice 8, Bottom Sheet 7, Confirmation 13. Tổng shared và mobile đạt 74/74. |
| Lint | `deno lint --no-config` đạt cho hai tệp mã/test Codex chỉnh. Mobile chưa có cấu hình hay script ESLint. |
| SHA-256 so với commit `8ede3af` | So theo đường dẫn và hash từng blob Git với tệp trên đĩa. Khớp 8/8 ảnh P0, 50/50 ảnh P1, 82/82 PNG runtime. |
| Metro Android | Chạy Expo CLI đã cài từ `apps/mobile` với `export --platform android --clear --output-dir <temp>`. Exit 0, 859 module. Đọc `metadata.json`, kiểm tra đủ 82 đường dẫn PNG riêng biệt và đối chiếu SHA-256 của nội dung 82 tệp đóng gói với 82 ảnh runtime. Bundle Hermes `index-8bbce44e7085a0127797c0301bdb9ecc.hbc`, 2.943.480 byte. |

### Kiểm tra lại trên Galaxy S23 FE

Mở **Cá nhân → Kiểm tra kết nối → Prototype UI V2 → Mục 10** bằng dev client nối với Metro của workspace LANG.

1. **Macro.** Trong **Bữa ăn thường**, xem dòng Cơm trắng ở chiều rộng 360dp và cỡ chữ hệ thống lớn. Đọc đủ “Đạm 10g”, “TB 102g”, “Béo 1g”, kể cả khi xuống dòng. Thử chạm nút tăng của stepper.
2. **Số món.** Xóa một dòng trong bữa 4 món, kiểm tra nhãn còn 3. Đóng rồi mở lại cùng mẫu, nhãn trở về 4. Mẫu **Phân rã món ghép** có 3 dòng thực phẩm kể cả trà đá. Mẫu **Nấu Nồi** hiện “Nguyên liệu — 3 món”.
3. **Ảnh.** Trong **Bữa ăn thường**, chạm Chín → Sống → Chín ở Rau muống luộc và kiểm tra ảnh đổi hai chiều. Để xem đúng ca trứng vừa sửa, từ Home nhập “100 g trứng gà ốp la”, dùng dòng đã khớp tên món, đổi Chín → Sống → Chín và hủy thẻ. Ảnh lần lượt là trứng ốp la, ảnh trứng nguyên quả của bộ minh họa, rồi ảnh ốp la. Ca trứng cũng đã được kiểm tra tự động.

### Chuẩn bị tích hợp M7

GitHub và local cùng trỏ tới `8ede3af` (feature) và `d084fc2` (main). Từ tổ tiên `ac860bd`, feature có 2 commit riêng và main có 4. Roadmap trên feature vẫn ghi M5, roadmap trên main đã ghi hoàn thành M1–M7. Hai nhánh cùng sửa `App.tsx`, `CaptureBar.tsx` và `HomeScreen.tsx`. Phase 5 local bổ sung điểm giao thứ tư ở `ConfirmationCard.tsx`. Đây là giao nhau theo đường dẫn. Kết quả conflict từng hunk chỉ xác định được khi tích hợp.

Sau nghiệm thu và khi chủ dự án cho phép, tạo checkpoint đủ các tệp Phase 5 và sao lưu lên GitHub. Tích hợp main vào feature trong LANG, đối chiếu từng phần từ merge base. Ưu tiên tab Tủ đồ, chụp và xác nhận hóa đơn, alias/Pantry Boost, hàng đợi SQLite và PendingDraftsBanner, nhắc bữa và tùy chọn đưa vào bộ eval. Giữ hành vi xác nhận và chống gửi trùng ở Home/Confirmation. Dùng bộ 98 thực phẩm cùng contracts của main, chạy lại các suite hai nhánh và kiểm tra các luồng giao nhau trên S23 FE. Chỉ xem xét gỡ LANG-main sau khi có bản tích hợp được nghiệm thu, checkpoint đã sao lưu, đã kiểm kê và bảo toàn cấu hình/dữ liệu local và ignored, worktree sạch và chủ dự án cho phép.

## 12. Nghiệm thu và đóng Phase 5

**Phase 5 — CLOSED — Owner Accepted · 06/12/2026.**

| Hạng mục | Kết quả | Bằng chứng |
|---|---|---|
| V01 · Dòng macro | PASS | Chủ dự án trực tiếp kiểm thử bản cuối trên Samsung Galaxy S23 FE. |
| V02 · Số lượng thực phẩm | PASS | Chủ dự án trực tiếp kiểm thử bản cuối trên Samsung Galaxy S23 FE. |
| V03 · Hình minh họa Sống/Chín | PASS | Chủ dự án trực tiếp kiểm thử bản cuối trên Samsung Galaxy S23 FE. |
| Owner Visual Acceptance | PASS | Chủ dự án chấp nhận thiết kế, bố cục và trải nghiệm tương tác hiện tại trên Samsung Galaxy S23 FE. |
| Kiểm thử tự động | 74/74 PASS | Codex chạy trên bản cuối (27 shared và 47 mobile). |
| Metro Android Export | PASS | Codex xác minh 82/82 PNG runtime có trong bản xuất. |
| SHA-256 | PASS | 58/58 ảnh nguồn và 82/82 PNG runtime khớp từng tệp với commit `8ede3af`. |

Các hạng mục QA mở rộng ở mục 8–9 tiếp tục theo dõi theo bằng chứng riêng, gồm benchmark FPS và các bài kiểm tra kỹ thuật chuyên sâu chưa có kết quả.
