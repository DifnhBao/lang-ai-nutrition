# LẠNG — Visual Specification V2 (Modern Vietnamese Nutrition)

> **Phong cách:** Vietnamese Organic × Premium Lifestyle  
> **Thương hiệu chính thức:** **LẠNG** (1 lạng = 100g)  
> **Thiết bị mục tiêu:** Samsung Galaxy S23 FE (Android edge-to-edge, màn hình AMOLED ~360–412dp width, 1080×2340px)  
> **Ràng buộc kỹ thuật:** 100% React Native lõi (Expo SDK 58 / RN 0.88), không thêm native dependency (`react-native-svg`, `expo-linear-gradient`, `expo-font`, `@expo/vector-icons`, `react-native-reanimated`).  
> **Nguồn tham chiếu ưu tiên:**
> 1. [reference-01-core-experience.png](reference-01-core-experience.png) — Home, Voice Recording, AI Confirmation
> 2. [reference-02-pots-pantry.png](reference-02-pots-pantry.png) — Pots, Pantry
> 3. [reference-03-profile-supporting.png](reference-03-profile-supporting.png) — Profile, Supporting

> [!NOTE]
> **Quy ước đánh dấu nguồn thông số trong tài liệu này:**
> - **`[Ước lượng từ mockup]`**: Kích thước, tỷ lệ, khoảng cách đo và suy diễn trực tiếp từ 3 ảnh mockup tham chiếu.
> - **`[Đã kiểm chứng kỹ thuật]`**: Thông số đã kiểm chứng trong mã nguồn repo (`tokens.ts`, `useKeyboardHeight.ts`, WCAG 2.1 contrast calculation) hoặc chuẩn Android accessibility.
> - **`[Chờ kiểm chứng trên S23 FE]`**: Thông số hiển thị thị giác thực tế cần đối chiếu qua screenshot trực tiếp trên Samsung Galaxy S23 FE ở các checkpoint nghiệm thu.

> [!IMPORTANT]
> **Nguyên tắc Khóa Phạm Vi UI (UI Scope Lock — áp dụng xuyên suốt từ Phase 4 trở đi trên nhánh `feature/ui-ux-redesign-v2`):**
> - Nhánh `feature/ui-ux-redesign-v2` **chỉ tập trung hoàn thiện giao diện UI/UX** (bố cục, thẩm mỹ, tài nguyên minh họa, tương tác UI và tích hợp tối thiểu để bảo toàn hành vi hiện có).
> - **Không mở rộng phạm vi** sang sửa lỗi nghiệp vụ, AI, logic dinh dưỡng, backend, API, database, native dependencies hay tối ưu kiến trúc kỹ thuật không trực tiếp phục vụ UI.
> - Khi phát hiện lỗi logic/nghiệp vụ/kỹ thuật trong quá trình redesign: **ghi nhận vào [KNOWN_ISSUES.md](problems/KNOWN_ISSUES.md)** với ID tiếp nối (`LANG-KI-007`, …), nêu rõ bằng chứng, hiện tượng, ảnh hưởng, trạng thái và phân biệt lỗi đã xác nhận với giả thuyết — không tự điều tra sâu, không tự sửa và không tự đánh dấu đã xử lý.
> - Nếu thay đổi UI trực tiếp gây regression chức năng hiện có: chỉ thực hiện thay đổi tối thiểu cần thiết để khôi phục hành vi cũ; nếu cần sửa nghiệp vụ hoặc backend thì báo cáo riêng trước khi thực hiện.

---

## 1. Bảng màu & Semantic Tokens (`apps/mobile/src/theme/tokens.ts`)

### 1.1 Bảng màu cơ sở (Khóa cứng theo yêu cầu thiết kế)
| Tên màu | Hex | Vai trò chính |
|---|---|---|
| **Forest Green** | `#214E39` | Primary CTA, Active Tab, Brand Wordmark, Ring end-tone |
| **Warm Ivory** | `#F7F5EE` | Nền canvas chính toàn ứng dụng |
| **Soft Sage** | `#DCE8D2` | Ring track, Voice mic halo, Active soft pill, Banner tích cực |
| **Fresh Lime** | `#C6E58A` | Ring start-tone, Progress highlight, Accent hữu cơ |
| **Natural Sand** | `#E9CBA7` | Điểm nhấn ấm (claypot, thẻ ấm nhẹ, subtle badge) |
| **Deep Ink** | `#263D2E` | Màu chữ chính & số liệu chính |

### 1.2 Semantic Tokens & Kiểm chứng độ tương phản WCAG 2.1 `[Đã kiểm chứng kỹ thuật]`
| Token | Hex | Nền sử dụng điển hình | Tỷ lệ tương phản xấp xỉ | Ghi chú sử dụng |
|---|---|---|---|---|
| `forest` | `#214E39` | `canvas` (`#F7F5EE`) / `surface` (`#FCFBF7`) | ~8.9:1 / ~9.2:1 (AAA) | Nút chính, chữ thương hiệu, tab active |
| `forestPressed` | `#1A3F2E` | `inkOnForest` (`#FFFFFF`) | ~11.8:1 (AAA) | Trạng thái nhấn giữ nút chính |
| `forestMid` | `#2F654A` | `inkOnForest` (`#FFFFFF`) | ~6.8:1 (AA+) | Sắc trung gian nút/thanh pill |
| `sage` | `#DCE8D2` | `forest` (`#214E39`) | ~7.5:1 (AAA) | Track vòng tròn, vòng halo micro, pill mềm |
| `sageSoft` | `#EDF4E7` | `forest` (`#214E39`) | ~8.3:1 (AAA) | Nền banner thành công, thẻ active nhẹ |
| `lime` | `#C6E58A` | `forest` (`#214E39`) | ~6.6:1 (AA+) | Đầu cung tiến độ, highlight trên nền xanh đậm (không dùng làm chữ trên nền trắng) |
| `limeDeep` | `#5F9642` | `surface` (`#FCFBF7`) | ~3.6:1 (AA UI) | Thanh tiến độ trên nền sáng (không dùng làm chữ nhỏ <14px) |
| `sand` | `#E9CBA7` | `ink` (`#263D2E`) | ~7.3:1 (AAA) | Điểm nhấn ấm |
| `sandSoft` | `#F3E9D8` | `ink` (`#263D2E`) | ~9.8:1 (AAA) | Nền thẻ ấm nhẹ, nhãn khẩu phần phụ |
| `canvas` | `#F7F5EE` | — | — | Nền màn hình & Bottom Sheet |
| `surface` | `#FCFBF7` | — | — | Nền thẻ tiêu chuẩn (dịu hơn trắng tinh trên AMOLED) |
| `surfaceElevated` | `#FFFFFF` | — | — | Ô nhập liệu, thẻ nổi bật |
| `surfaceSubtle` | `#EFECE2` | — | — | Thẻ tổng macro, nền nút phụ, track segmented inactive |
| `illustrationBg` | `#F4F1E7` | — | — | Khung nền mềm cho minh họa khi cần |
| `backdrop` | `rgba(20, 35, 25, 0.52)` | — | — | Màn tối mờ phía sau Bottom Sheet |
| `border` | `#E5E1D5` | — | — | Viền mảnh mặc định |
| `borderStrong` | `#CFCAB9` | — | — | Viền ô input, viền nút phụ |
| `divider` | `#EAE6DA` | — | — | Đường kẻ phân cách nội bộ thẻ |
| `ink` | `#263D2E` | `canvas` / `surface` | ~11.1:1 / ~11.5:1 (AAA) | Tiêu đề, số liệu chính |
| `inkSecondary` | `#4A5F52` | `canvas` / `surface` | ~6.2:1 / ~6.5:1 (AA+) | Nội dung phụ, phụ đề |
| `inkMuted` | `#5D7064` | `canvas` / `surface` | ~4.7:1 / ~4.9:1 (AA) | Nhãn nhỏ, giờ ăn, đơn vị (chỉnh đậm hơn `#6E7F73` để đạt AA ≥4.5:1) |
| `inkSubtle` | `#6D7E73` | `surface` (`#FCFBF7`) / `#FFFFFF` | ~4.0:1 / ~4.15:1 | Placeholder ô nhập & metadata phụ (tăng tương phản sau khi đối chiếu thực tế trên S23 FE) |
| `protein` / `proteinTrack` / `proteinSoft` | `#2563EB` / `#DBEAFE` / `#EFF6FF` | `surface` | ~5.0:1 (AA) | Ngữ nghĩa Đạm bất biến |
| `carb` / `carbText` / `carbTrack` / `carbSoft` | `#D97706` / `#B45309` / `#FDE68A` / `#FEF3C7` | `surface` | Bar ~3.1:1 (AA UI) · Text `#B45309` ~4.9:1 (AA) | Ngữ nghĩa Tinh bột bất biến; dùng `carbText` cho nhãn chữ nhỏ để đạt chuẩn AA |
| `fat` / `fatTrack` / `fatSoft` | `#E11D48` / `#FECDD3` / `#FFF1F2` | `surface` | ~4.55:1 (AA) | Ngữ nghĩa Chất béo bất biến |
| `warning` / `warningText` / `warningSoft` / `warningBorder` | `#D97706` / `#925203` / `#FDF4E1` / `#F2D399` | `warningSoft` | ~5.7:1 (AA+) | Cờ `AI ước tính`, `Dầu gợi ý`, cảnh báo nhẹ |
| `overTarget` | `#D95D24` | `surface` | ~3.7:1 (AA UI) | Trạng thái vượt mục tiêu kcal (tông cam đất ấm, không gây lo âu) |
| `danger` / `dangerSoft` / `dangerBorder` | `#C83232` / `#FCEAEA` / `#F5C2C2` | `dangerSoft` | ~4.9:1 (AA) | Lỗi, xóa món, đăng xuất |
| `disabledBg` / `disabledInk` | `#DDD9CE` / `#85918A` | `disabledBg` | ~2.7:1 (chuẩn disabled) | Trạng thái vô hiệu hóa |

### 1.3 Chính sách tương thích Alias V1 `[Đã kiểm chứng kỹ thuật]`
- Mọi key V1 trong `COLORS` (`brand`, `brandDark`, `brandSoft`, `brandBorder`, `amber`, `amberDark`, `amberSoft`, `amberBorder`, `orange`, `danger`, `dangerSoft`, `canvas`, `surface`, `surfaceSubtle`, `border`, `borderStrong`, `ink`, `inkSecondary`, `inkMuted`, `inkSubtle`, `protein`, `proteinSoft`, `carb`, `carbSoft`, `fat`, `fatSoft`) được **giữ nguyên tên** và ánh xạ sạch sang bảng màu V2 tương ứng để không gãy bất kỳ màn hình V1 nào trong suốt quá trình chuyển đổi từ Phase 1 → Phase 7.

---

## 2. Typography & Hệ thống phân cấp chữ (`apps/mobile/src/theme/typography.ts`)

- **Font hệ thống:** Sans-serif mặc định Android (Roboto trên Samsung S23 FE) — hỗ trợ trọn vẹn dấu tiếng Việt nhiều tầng (`Ầ`, `Ặ`, `Ạ`, `Ữ`, `Ể`) và `fontVariant: ['tabular-nums']` không cần nạp `expo-font`.
- **Quy tắc số liệu:** **100% chỉ số dinh dưỡng** (kcal, gram, macro, %, BMI, đồng hồ ghi âm) bắt buộc áp dụng `TABULAR_NUMS` (`fontVariant: ['tabular-nums']`) để tránh rung giật layout khi thay đổi số.
- **Chiều cao dòng (lineHeight) an toàn cho dấu tiếng Việt:** Tối thiểu `1.28×` cho tiêu đề lớn và `1.38×` cho văn bản thân để tránh cắt đỉnh/đáy dấu chữ (`Ạ`, `Ộ`, `Ệ`).

| Role | Size | Weight | LineHeight | LetterSpacing | Dùng cho | Nguồn |
|---|---|---|---|---|---|---|
| `heroMetric` | `32px` | `800` | `38px` | `-0.8` | Số kcal còn lại chính giữa `CalorieRing` | `[Ước lượng từ mockup]` |
| `displayNumber` | `26px` | `800` | `32px` | `-0.5` | Kcal mục tiêu ở Profile, tổng kcal nổi bật | `[Ước lượng từ mockup]` |
| `screenTitle` | `24px` | `800` | `30px` | `-0.4` | Tiêu đề `Hôm nay`, `Nồi của tôi`, `Cá nhân` | `[Ước lượng từ mockup]` |
| `sheetTitle` | `19px` | `800` | `25px` | `-0.2` | Tiêu đề Bottom Sheet (`Đã phân tích bữa ăn`, `Đang ghi bữa ăn...`) | `[Ước lượng từ mockup]` |
| `sectionTitle` | `16px` | `800` | `22px` | `-0.1` | Tiêu đề mục (`Nhật ký bữa ăn`, `Ăn lại nhanh`, `Chỉ số cơ thể`) | `[Ước lượng từ mockup]` |
| `cardTitle` | `15px` | `700` | `21px` | `0` | Tên món ăn, tên Nồi, tên bữa | `[Đã kiểm chứng kỹ thuật]` |
| `bodyStrong` | `14px` | `700` | `20px` | `0` | Nhãn giá trị, nút phụ | `[Đã kiểm chứng kỹ thuật]` |
| `body` | `14px` | `500` | `20px` | `0` | Nội dung giải thích ngắn, transcript | `[Đã kiểm chứng kỹ thuật]` |
| `captionStrong` | `12px` | `700` | `17px` | `0` | Nhãn macro, giờ ăn, gram | `[Đã kiểm chứng kỹ thuật]` |
| `caption` | `12px` | `500` | `17px` | `0` | Phụ đề 1 dòng, ghi chú | `[Đã kiểm chứng kỹ thuật]` |
| `micro` | `11px` | `700` | `15px` | `0.1` | Badge pill, nhãn tab đáy | `[Đã kiểm chứng kỹ thuật]` |
| `buttonLg` | `15px` | `800` | `20px` | `0.1` | Nút CTA chính (`Xác nhận bữa ăn`) | `[Đã kiểm chứng kỹ thuật]` |

---

## 3. Spacing, Radii, Border & Shadow

- **Lưới Spacing (8pt grid — `SPACE`):** `xs: 4` · `sm: 8` · `md: 12` · `lg: 16` · `xl: 20` · `xxl: 24` · `xxxl: 32`.
  - Lề ngang tiêu chuẩn màn hình: **`16px`** `[Đã kiểm chứng kỹ thuật]`.
  - Khoảng cách giữa các section trên ScrollView: **`16–20px`** `[Ước lượng từ mockup]`.
  - Khoảng cách giữa các thẻ trong danh sách: **`10px`** `[Ước lượng từ mockup]`.
  - Padding nội bộ thẻ tiêu chuẩn: **`14–16px`** `[Ước lượng từ mockup]`.
- **Bo góc (`RADII`):**
  - `sheet: 28` (góc trên Bottom Sheet) `[Ước lượng từ mockup]`
  - `hero: 22` (thẻ Hero / container lớn) `[Ước lượng từ mockup]`
  - `card: 18` (thẻ bữa ăn, thẻ Nồi, thẻ tổng dinh dưỡng) `[Ước lượng từ mockup]`
  - `control: 14` (nút phụ, ô nhập liệu, segmented track) `[Ước lượng từ mockup]`
  - `chip: 12` (thẻ nhỏ, nút stepper) `[Đã kiểm chứng kỹ thuật]`
  - `pill: 999` (CaptureBar pill, badge, thanh tiến độ, nút tròn) `[Đã kiểm chứng kỹ thuật]`
- **Viền (`BORDER_WIDTH`):** `hairline: 1`, `focused: 1.5`.
- **Shadow (mềm, ấm, ưu tiên border mảnh + nền kem sáng — tinh chỉnh sau Visual QA trên S23 FE):**
  - `CARD_SHADOW` (`SHADOWS.card`): `shadowColor: '#214E39'`, `shadowOpacity: 0.02`, `shadowRadius: 6`, `shadowOffset: { width: 0, height: 1 }`, `elevation: 0` `[Đã kiểm chứng trên S23 FE — giảm từ elevation 2 xuống 0 để triệt tiêu quầng bóng xám Material quanh thẻ thường]`.
  - `ELEVATED_SHADOW` (`SHADOWS.elevated`): `shadowColor: '#214E39'`, `shadowOpacity: 0.06`, `shadowRadius: 12`, `shadowOffset: { width: 0, height: 3 }`, `elevation: 2` (dành riêng cho thẻ nổi bật cần tách khỏi mặt nền).
  - `CTA_SHADOW` (`SHADOWS.cta`): `shadowColor: '#214E39'`, `shadowOpacity: 0.18`, `shadowRadius: 12`, `shadowOffset: { width: 0, height: 4 }`, `elevation: 3` (dành riêng cho CTA chính & CaptureBar).
  - `SHEET_SHADOW` (`SHADOWS.sheet`): `shadowColor: '#13271B'`, `shadowOpacity: 0.16`, `shadowRadius: 20`, `shadowOffset: { width: 0, height: -4 }`, `elevation: 10`.

---

## 4. Tỷ lệ các thành phần trên từng màn hình

*(Mọi tỷ lệ dưới đây là `[Ước lượng từ mockup]` trên khổ chuẩn ~390×844dp của S23 FE; sẽ được hiệu chỉnh ở `[Chờ kiểm chứng trên S23 FE]` trong Phase 3–7.)*

### 4.1 Home — `Hôm nay` (Reference 01)
- **Top Header (~52px cao):** Trái: Wordmark **LẠNG** (~22–24px) + phụ đề 11px *"Trợ lý dinh dưỡng AI của bạn"*. Phải: Avatar tròn `38×38px` (chạm chuyển sang Cá nhân).
- **Hero Summary Block:**
  - Tiêu đề `Hôm nay` + ngày thực (`Thứ Tư, 08 tháng 1`) ở góc trên trái; nền phong cảnh ruộng bậc thang mờ (~35–45% opacity) ôm góc trên phải (~160×88px).
  - Hàng chỉ số 2 cột (`gap: 16px`):
    - **Cột trái (~42% width):** `CalorieRing` kích thước **`136×136px`**, `strokeWidth: 12px`, tâm hiển thị 3 tầng: `Còn lại` (11px) → **`682`** (32px bold tabular) → `kcal` (12px).
    - **Cột phải (~58% width):** Khối `Đã nạp` + **`1.798`** `/ 2.480 kcal` + thanh tiến độ ngang mảnh (`6px`), bên dưới là 3 cột macro đều (`flex: 1`, `gap: 8px`) cho `Đạm`, `Tinh bột`, `Chất béo` kèm thanh bar `5px`.
- **Ăn lại nhanh (`QuickRepeatList` — giữ theo PRD F8):** Dải cuộn ngang giữa Hero và Nhật ký, mỗi thẻ rộng ~`156px`, cao ~`66px`, có minh họa nhỏ `32×32px` + tên + gram/kcal + nút `+`.
- **Nhật ký bữa ăn:** Header `Nhật ký bữa ăn` + số bữa thực tế (`3 bữa`). Mỗi thẻ bữa ăn cao tối thiểu ~`72px`, minh họa món `48×48px` bên trái, cột giữa tên bữa + giờ + tóm tắt món, cột phải kcal tabular + chevron mở rộng.
- **CaptureBar (neo trên Bottom Tab Bar):** Chiều cao `56px`, lề ngang `16px`, khoảng cách dưới `8px`.

### 4.2 Voice Recording Sheet (Reference 01)
- **Chiều cao sheet:** Tự co theo nội dung, ước lượng `46%–54%` chiều cao màn hình (`minHeight: ~360px`), nằm trên nền Home tối mờ (`backdrop`).
- **Trục giữa:** Grabber (`40×4px`) → Tiêu đề `Đang ghi bữa ăn...` → Pill đồng hồ (`0:08`, nền `sageSoft`, `paddingHorizontal: 14`, `paddingVertical: 4`) → `VoiceWaveform` (cao `48px`, ~28 thanh đối xứng) → Hàng 3 nút điều khiển (`✕` `44×44px` — Micro tròn trung tâm `68×68px` trong vòng halo `92×92px` màu `sage` — `■` `44×44px`) → Văn bản hướng dẫn trung thực (không live transcript giả) → Nút chuyển `"Hoặc nhập bằng văn bản ›"` (`minHeight: 46px`).
- **Trang trí:** Cành lá mờ góc trên phải (~`64×64dp`), dải phong cảnh làng quê đặt sát cạnh đáy sheet (`pointerEvents="none"`, chiều cao hiển thị thực tế khoảng `72–96dp` theo tỷ lệ file `800×280px` — **D09**). Chỉ đóng vai trò trang trí nền: không che chữ/nút thao tác, không chặn chạm, không làm mất bàn phím và không làm Bottom Sheet cao quá mức.

### 4.3 AI Confirmation Sheet (Reference 01)
- **Chiều cao sheet:** `maxHeight: 88%` (cao, ôm gần trọn màn hình, chừa hé đỉnh Home tối mờ).
- **Bố cục dọc:** Grabber → Header (`Đã phân tích bữa ăn` + phụ đề 1 dòng + nút đóng `44×44px`) → Transcript thật (nếu ghi âm) / Ô tên Nồi (nếu `intent === 'cook'`) → Danh sách món cuộn được (mỗi dòng có minh họa `48×48px`, tên món, gram + `Sống ⇄ / Chín ⇄`, kcal, stepper nhanh) → Khối `Tổng dinh dưỡng` (`surfaceSubtle`, kcal lớn bên phải, 3 cột macro có chấm màu + thanh ngang) → 2 nút đáy sticky: `✓ Xác nhận bữa ăn` (`52px`, Forest Green) + `Chỉnh chi tiết` (`46px`, Secondary).

### 4.4 Pots — `Nồi của tôi` (Reference 02)
- **Header:** Trái `Nồi của tôi` + phụ đề 1 dòng; Phải nút `+ Thêm nồi` (`Forest Green`, `minHeight: 40px` + `hitSlop`).
- **SegmentedControl:** `Đang có (N)` | `Đã hết`, full-width, `height: 44px`.
- **Thẻ Nồi (`PotCard`):** Minh họa nồi/món `58×58px` bên trái; cột phải gồm tên Nồi + phương pháp nấu + nút mở rộng/hành động, dòng phụ `Còn khoảng X phần · ≈ Y kcal/phần` (nếu có `planned_servings`) hoặc `Còn ~X% · Tổng Y kcal`, thanh tiến độ `8px` + pill `%`, và hàng hành động gọn (`Ăn từ nồi này`, `Cân chín`, `Đã hết`).

### 4.5 Profile — `Cá nhân` (Reference 03 — Đã duyệt D04)
- **Header:** Tiêu đề `Cá nhân`, thẻ hồ sơ ngang có Avatar tròn `56×56px` + tên hiển thị (hoặc email) + `Mục tiêu: Tăng cơ`.
- **Thẻ Chỉ số cơ thể:** Header `Chỉ số cơ thể` + nút `Cập nhật ›`; hàng 3 cột đều (`Cân nặng` kg | `Chiều cao` cm | `BMI` chỉ hiển thị số thuần, không kèm nhãn chẩn đoán y tế).
- **Thẻ Mục tiêu dinh dưỡng:** Header `Mục tiêu dinh dưỡng` + nút `Sửa ›`; số lớn `2.480 kcal / ngày` + 3 cột macro `Đạm / Tinh bột / Chất béo` có thanh màu.
- **Thẻ Khẩu phần quen thuộc & Cài đặt:** Cỡ bát cơm (Nhỏ/Vừa/Lớn + Tự nhập), Dầu mỗi lần nấu (Ít/Vừa/Nhiều + Tự nhập), hàng settings `Vận động`, `Hướng mục tiêu`, `Kiểm tra kết nối`, `Đăng xuất`.

---

## 5. Kích thước & vị trí hình minh họa

| Loại minh họa | Kích thước hiển thị (dp) | Kích thước PNG gốc khuyến nghị | Vị trí sử dụng |
|---|---|---|---|
| **Món ăn trong Nhật ký bữa ăn (Home)** | `46×46` – `48×48` | `256×256` PNG trong suốt | Trái thẻ bữa ăn |
| **Món ăn trong AI Confirmation** | `48×48` – `52×52` | `256×256` PNG trong suốt | Trái mỗi dòng món |
| **Món ăn trong Quick Repeat** | `30×30` – `32×32` | `256×256` PNG trong suốt | Đầu thẻ ăn lại nhanh |
| **Món Nồi trong Pots (`PotCard`)** | `58×58` – `60×60` | `256×256` PNG trong suốt | Trái thẻ Nồi |
| **Nguyên liệu trong Pantry (M6)** | `44×44` – `48×48` | `256×256` PNG trong suốt | Trái thẻ nguyên liệu |
| **Logo siêu thị (`BrandLogo`)** | `20×20` – `24×24` (badge) | `96×96` PNG | Cạnh nhãn siêu thị (BHX / Maxidi fallback) |
| **Phong cảnh Hero Home** | ~`170×92` (góc trên phải) | `600×320` PNG trong suốt | Nền mờ phía sau tiêu đề `Hôm nay` |
| **Dải phong cảnh đáy Voice Sheet (D09)** | `100%` chiều ngang × ~`72–96dp` (tỷ lệ `2,86:1`, `pointerEvents="none"`) | `800×280px` PNG 32-bit Lossless trong suốt | Sát đáy Voice Recording Sheet (chỉ trang trí) |
| **Cành lá góc Bottom Sheet** | `64×64` | `256×256` PNG trong suốt | Góc trên phải Voice & AI Confirmation Sheet |
| **Avatar thiên nhiên mặc định** | `38×38` (Home) / `56×56` (Profile) | `256×256` PNG | Header Home & Header Profile |

---

## 6. Kích thước Button, Icon & Touch Target `[Đã kiểm chứng kỹ thuật]`

- **Vùng chạm tối thiểu (Android Accessibility / Thumb-First):** Mọi phần tử tương tác phải đạt **`≥ 44×44dp`** (trực tiếp bằng `minWidth`/`minHeight` hoặc mở rộng bằng `hitSlop`).
- **Primary CTA Button (`lg`):** `minHeight: 52px`, `borderRadius: 16–26px` (hoặc `pill` cho nút xác nhận nổi bật).
- **Secondary Button (`md`):** `minHeight: 46px`, `borderRadius: 14–16px`.
- **Compact Pill Button (`sm`, vd `+ Thêm nồi`):** `height: 38–40px` kèm `hitSlop={6}`.
- **Icon kích thước chuẩn:**
  - Bottom Tab icon: `22×22px`.
  - CaptureBar action icon: `20×20px` trong nút chạm `44×44px`.
  - Inline action / close icon: `18×18px` trong nút chạm `44×44px` (hoặc `36×36px` + `hitSlop={6}`).
  - Inline stepper `−` / `+`: `32×32px` nhìn thấy + `hitSlop={6}` → vùng chạm `44×44px`, khoảng cách giữa 2 nút đủ tách biệt tránh bấm nhầm.

---

## 7. Bottom Navigation, CaptureBar & Bottom Sheets

### 7.1 Bottom Navigation (D02)
- **3 tab hiện hành:** `Hôm nay` (`home`) · `Nồi của tôi` (`pots`) · `Cá nhân` (`profile`).
- **Mở rộng M6:** Mảng `TABS` cấu trúc mở, chia `flex: 1` đều nhau; thêm `{ id: 'pantry', label: 'Tủ đồ' }` ở M6 không cần sửa layout container.
- **Thông số:** Nền `COLORS.surface`, viền trên `1px COLORS.border`, `paddingTop: 8px`, `paddingBottom: Platform.OS === 'android' ? 12 : 22` (tăng thêm nếu cần cho gesture bar Android), `minHeight: 58px`. Tự ẩn hoàn toàn khi `keyboardHeight > 0`.
- **Trạng thái Active:** Icon tô đậm `COLORS.forest`, nhãn `11px fontWeight '800' COLORS.forest`, có pill nền `COLORS.sageSoft` mảnh (`48×30px`) bọc nhẹ icon để phân biệt tức thì.

### 7.2 CaptureBar (D03)
- **Trạng thái nghỉ (Default — Thumb-First):** Thanh pill lớn `height: 56px`, `borderRadius: 999`, nền `COLORS.forest`, `CTA_SHADOW`:
  ```
  [ (Mic 44×44) |  Ghi bữa ăn / Nói hoặc nhập món ăn... (flex: 1)  | (Camera 44×44) (Keyboard 44×44) ]
  ```
  - Chạm **Micro** hoặc vùng trung tâm: Mở `VoiceRecordingSheet` (Phase 4) — chạm riêng từng vùng không chồng lấn.
  - Chạm **Camera** (`44×44px`, `marginRight: 4px`): Mở thẳng `CameraCaptureModal` (M5 Nhãn dinh dưỡng).
  - Chạm **Keyboard** (`44×44px`): Chuyển mượt sang trạng thái **Text Input Composer** và focus `TextInput`.
- **Trạng thái nhập chữ (Text Mode):** Thanh trắng sáng (`surfaceElevated`, viền `forest`), giữ nút Camera (`44×44`), `TextInput` đa dòng (`minHeight: 44, maxHeight: 96`), nút đóng/quay lại Mic hoặc nút Gửi `↑` Forest Green (`44×44`).

### 7.3 BottomSheetModal (Chuẩn dùng chung toàn app)
- **Backdrop:** `COLORS.backdrop` (`rgba(20, 35, 25, 0.52)`), chạm vùng trống để đóng khi `dismissable = true`.
- **An toàn bàn phím & Edge-to-edge:**
  - Android: Cộng `paddingBottom: keyboardHeight` (từ `useKeyboardHeight()`) trực tiếp lên container backdrop; không dựa vào `KeyboardAvoidingView` vốn thiếu ổn định trên Android edge-to-edge.
  - iOS: Dùng `KeyboardAvoidingView` `behavior="padding"`.
  - Chiều cao tối đa: `maxHeight: '90%'` (hoặc tùy chỉnh qua prop), cho phép phần thân cuộn độc lập khi nội dung dài hoặc bàn phím mở.
- **Nút Back phần cứng Android:** `Modal.onRequestClose` gọi `onClose()` khi `dismissable && !busy`; chặn đóng nhầm khi đang gọi RPC lưu dữ liệu (`busy = true`).
- **Safe Area đáy:** Mặc định `paddingBottom: Platform.OS === 'android' ? 20 : 30` (bảo đảm nút CTA không dính sát thanh cử chỉ Android trên S23 FE).

---

## 8. Trạng thái Loading, Empty, Error, Disabled & Keyboard

| Trạng thái | Quy chuẩn hiển thị V2 |
|---|---|
| **Loading (Initial / Button / Skeleton)** | Không để màn hình trắng trơn. Nút `PrimaryButton` khi `loading=true` giữ nền `forestMid` (`#2F654A`) kèm spinner `#FFFFFF` (tương phản ~6.8:1 AAA, không hạ về nền be xám làm mờ spinner). Khung skeleton dùng `COLORS.surfaceSubtle` (`opacity` pulse nhẹ 0.45↔1.0, `useNativeDriver: true`). |
| **Empty** | `StatusBanner` / `EmptyStateCard` nền `COLORS.surface`, viền `COLORS.border`, tiêu đề ngắn 1 dòng + gợi ý hành động cụ thể 1–2 dòng + tối đa 1 nút phụ (`PrimaryButton` variant `secondary`). |
| **Error** | `StatusBanner` variant `error` (nền `dangerSoft`, viền `dangerBorder`, chữ `danger` + ký hiệu `×` trong huy hiệu tròn, không chỉ dựa vào màu sắc), thông báo tiếng Việt đời thường. |
| **Warning / AI Estimate** | `StatusBanner` variant `warning` (nền `warningSoft`, viền `warningBorder`, chữ `warningText` + ký hiệu `!` trong huy hiệu tròn), dùng cho `ai_estimate`, `oil_suggestion`, hoặc cảnh báo độ tin cậy thấp. |
| **Success / Info** | `StatusBanner` gắn ký hiệu nhận diện phi màu sắc rõ ràng (`✓` cho `success`, `i` cho `info`). |
| **Disabled** | Nút khi `disabled=true` (không loading) dùng nền `disabledBg` (`#DDD9CE`) + chữ `disabledInk` (`#85918A`); thẻ hoặc chip dùng `opacity: 0.5` và khóa `disabled={true}` chống double-tap/gửi trùng. |
| **Keyboard Active** | Ẩn Bottom Tab Bar (`keyboardHeight > 0`); `HomeScreen` / `PotsScreen` / `BottomSheetModal` nâng vùng nhập và nút xác nhận lên sát đỉnh bàn phím. |

---

## 9. Responsive, Font Scaling, Safe Area & Android Edge-to-Edge

- **Màn hình nhỏ vs. tiêu chuẩn (360dp – 430dp):**
  - Mọi khối 2 cột (như `CalorieRing` + Macro phải) dùng `flex` linh hoạt thay vì chiều rộng cố định vượt quá 320dp; trên màn hẹp `< 370dp`, `CalorieRing` tự thu gọn từ `136px` xuống `120px` để 3 cột macro không xuống dòng vỡ chữ.
- **Font Scaling (Accessibility):**
  - Cho phép người dùng tăng cỡ chữ hệ thống, nhưng đặt **`maxFontSizeMultiplier`** hợp lý để chống vỡ layout:
    - Số hero trong vòng tròn / pill nhỏ / tab label: `maxFontSizeMultiplier = 1.15`.
    - Nút CTA / tiêu đề thẻ: `maxFontSizeMultiplier = 1.25`.
    - Nội dung văn bản thường: `maxFontSizeMultiplier = 1.35`.
- **Safe Area & Edge-to-Edge (Android S23 FE):**
  - Top inset dùng `StatusBar.currentHeight` (Android) / `44` (iOS) như `App.tsx` hiện tại; `StatusBar` đặt `style="dark"` trên nền Warm Ivory `#F7F5EE` (trừ `CameraCaptureModal` nền tối).
  - Mọi màn hình cuộn kết thúc với `paddingBottom >= 24px` để không bị cấn sát thanh điều hướng/gesture bar.

---

## 10. Quy tắc hiển thị số liệu thật, thiếu dữ liệu & vượt mục tiêu

- **Tách biệt hoàn toàn dữ liệu thật và tỷ lệ hiển thị (Visual Clamp):**
  - Thuật toán dinh dưỡng trong `packages/shared/src/nutrition.ts` **không thay đổi**.
  - Thanh/vòng tiến độ chỉ clamp phần hiển thị hình học về `[0, 1]` (`clampedRatio`); con số in ra cho người dùng **luôn là số thực** từ DB/tính toán.
- **Các trường hợp biên của `CalorieRing` & `MacroProgressBar` (thống nhất ngưỡng nghiệp vụ hiện có `+80 kcal` từ `DaySummary.tsx`):**
  - **Không chỉ dựa vào màu sắc:** Mọi trạng thái đều đi kèm nhãn chữ rõ ràng + ký hiệu/con số thực + `accessibilityValue` cho trình đọc màn hình.
  - `target <= 0` hoặc chưa có hồ sơ (`target === null/undefined/NaN`): Trạng thái `unset` — vòng track trống hoàn toàn (`clampedRatio = 0`), hiển thị `Mục tiêu` / `—` / `chưa đặt` (không chia cho 0, không hiện `NaN%` hay `Infinity`).
  - `current === 0` và `target > 0`: Trạng thái `empty` — vòng track Soft Sage hoàn toàn sạch, hiển thị toàn bộ `target` (`Còn lại 2.480 kcal`).
  - `0 < current < target`: Trạng thái `progress` — cung chuyển sắc mềm Fresh Lime (`#BCE07E`) → Forest Green (`#214E39`) dựng bằng đoạn capsule tiếp tuyến qua GPU float transform, hiển thị số còn thiếu (`Còn lại 682 kcal`).
  - `target <= current <= target + 80 kcal` (đạt mục tiêu trong biên độ dung sai `+80 kcal` hiện hành): Trạng thái `complete` — vòng tròn đầy **100% Forest Green liền mạch (`#214E39`)** (tránh vết nối sáng/tối ở vị trí 12 giờ), hiển thị `Hôm nay` / `✓ Đủ` / `mục tiêu`.
  - `current > target + 80 kcal` (vượt mục tiêu trên ngưỡng `+80 kcal` hiện hành — loại bỏ con số `103%` gây mâu thuẫn trước đây): Trạng thái `over` — vòng tròn đầy **100% cam đất liền mạch (`overTarget` `#D95D24`)**, hiển thị chính xác `Vượt mục tiêu` / `+240` / `kcal`.
- **Thiếu dữ liệu hồ sơ (Profile — D04):**
  - Thiếu `weight_kg` hoặc `height_cm` (hoặc `<= 0`): BMI hiển thị `—`, tuyệt đối không tính ra `NaN`/`0` và không gắn nhãn phân loại y tế ("Thiếu cân / Béo phì").

---

## 11. Khác biệt có chủ đích giữa Mockup và Ứng dụng thật

| Hạng mục | Mockup | Ứng dụng LẠNG V2 thực tế | Lý do |
|---|---|---|---|
| Tên thương hiệu | In nhầm "LẶNG" trong header | **LẠNG** (100% chuẩn xác) | Yêu cầu thương hiệu bắt buộc |
| Bottom Navigation | 4–5 tab (gồm Tủ đồ / Ghi âm) | **3 tab thật** (`Hôm nay`, `Nồi của tôi`, `Cá nhân`), mở rộng 4 tab ở M6 | Quyết định **D02** — 0 tab chết |
| Nút Camera | Không có trên Home | **Giữ ngay trong CaptureBar** cạnh Keyboard | Quyết định **D03** — bảo toàn M5 |
| Ăn lại nhanh | Không hiện trên Home | **Giữ `QuickRepeatList`** dạng thẻ ngang gọn V2 | Bảo toàn PRD F8 & tốc độ <1s |
| Chuông & Lịch / "Xem chi tiết >" | Có trên Home | Ẩn chuông (chờ M7) & thay bằng số bữa thật / mở rộng | Không tạo nút chết |
| Transcript lúc ghi âm | Hiện câu mẫu trực tiếp | Hiện câu hướng dẫn + `Tối đa 30 giây` | Hệ thống 1-call chỉ trả transcript sau `/parse` |
| Profile Tiến độ & Thống kê | Ref 02 có thẻ tăng 3,5kg | Dùng bố cục **Ref 03** (Chỉ số cơ thể + BMI thuần + Mục tiêu thật) | Quyết định **D04** — không giả lập số liệu |
| Pantry tồn kho & hạn dùng | Ref 02/03 có thanh tồn kho & ngày hết hạn | Không triển khai ở v1 (Phase 8 chỉ làm spec & component đúng PRD F7) | PRD v1 cấm trừ tồn kho |

---

## 12. Asset Requirements cho Phase 2 (Áp dụng D01)

1. **Cổng duyệt phong cách bắt buộc (6–8 mẫu đại diện trước khi sản xuất hàng loạt):**
   - `phở bò` (từ `vnlogos` MIT — kiểm chứng độ khớp phong cách với màu nước hữu cơ)
   - `ức gà` (nguyên liệu cốt lõi `foods_v1.csv`)
   - `trứng` (nguyên liệu cốt lõi `foods_v1.csv`)
   - `cơm trắng` (bát cơm Việt hằng ngày)
   - `chuối` (trái cây — xuất hiện trực tiếp trong Ref 01)
   - `thịt kho trứng` (nồi đất — xuất hiện trực tiếp trong Ref 02)
   - `phong cảnh ruộng bậc thang` (nền mờ Hero Home Ref 01)
   - `cành lá` (trang trí góc trên phải Bottom Sheet Ref 01)
2. **Định dạng & Quy chuẩn kỹ thuật:**
   - PNG nền trong suốt (alpha channel sạch, không viền răng cưa trắng khi đặt trên nền Warm Ivory `#F7F5EE`).
   - Kích thước chuẩn: `256×256px` cho món/nguyên liệu, `64×64px` đơn sắc `#FFFFFF` cho UI icons (`tintColor`), tối đa `800px` rộng cho ảnh phong cảnh.
   - **Ngân sách dung lượng đã phê duyệt (D08 & D10 — 100% PNG 32-bit RGBA Lossless):** Tổng thực tế cho **82 PNG runtime** P0+P1 (`58` màu nước + `24` vector nội bộ) là **`4.353,9 KB` (`~4,25 MB`)**, nằm trong khung ngân sách **D08 (`~3,9 – 4,3 MB`)** đã được Chủ dự án chấp thuận thay cho ước lượng `< 2MB` ban đầu của Phase 0 nhằm bảo toàn tuyệt đối chất lượng loang màu nước và viền bóng alpha (0% quantization).
3. **Bản quyền & Ghi nguồn:**
   - Mọi tài nguyên đưa vào repo phải có mục ghi nguồn rõ ràng trong `apps/mobile/assets/illustrations/ATTRIBUTION.md`: tách riêng tác phẩm MIT (`vnlogos` dishes & lines), tài nguyên tự tạo/chủ dự án cung cấp, và logo thương hiệu siêu thị (Trademark — chỉ dùng nhận diện).
   - Không sử dụng ảnh Pro có phí hoặc có watermark.

---

## 13. UI Performance & Motion Quality

*(Bổ sung từ đợt **UI Performance & Motion Polish** trên nhánh `feature/ui-ux-redesign-v2`; chuẩn áp dụng xuyên suốt cho các phase UI tiếp theo.)*

### 13.1 Nguyên tắc ưu tiên
- **Ưu tiên cảm giác mượt mà và phản hồi tức thì hơn trang trí quá nặng.** Khi đứng trước lựa chọn giữa hiệu ứng thị giác phức tạp gây giật khung hình và bố cục sạch mượt trên thiết bị thật (Samsung Galaxy S23 FE), luôn ưu tiên độ mượt mà không phá vỡ phong cách Vietnamese Organic đã khóa.
- **Chuẩn mực đo lường trung thực:** Mục tiêu vận hành mượt **60 FPS** (không rớt khung hình khi mở/đóng sheet, ghi âm hoặc cuộn danh sách) chỉ được ghi nhận là đạt sau khi đo kiểm thực tế trên Samsung Galaxy S23 FE (có phân biệt môi trường Dev Client `__DEV__` và bản dựng Preview/Release).

### 13.2 Bốn trụ cột chất lượng giao diện V2
| Trụ cột | Tiêu chuẩn bắt buộc |
|---|---|
| **Visual Quality** | Bảo toàn trung thực bảng màu, tỷ lệ, bo góc và độ sắc nét đã nghiệm thu. Không để `scaleY` làm biến dạng quá mức độ bo tròn thanh waveform; giữ rõ độ phân cấp chữ và độ tương phản. |
| **Responsiveness** | Mọi tương tác chạm chính (mở/đóng sheet, mở/thu gọn thẻ nhật ký bữa ăn, bấm `Ăn lại nhanh`, dừng/hủy ghi âm) phản hồi tức thì, không để backdrop vô hình chặn chạm hoặc làm chồng 2 modal kế tiếp nhau. |
| **Motion Quality** | Toàn bộ chuyển động UI dùng `Animated` lõi với `useNativeDriver: true` trên `transform` (`translateY`, `scaleY`, `scale`) và `opacity`; gắn `isInteraction: false` cho animation trang trí/liên tục. `BottomSheetModal` tách riêng backdrop fade (`220ms` mở / `180ms` đóng) và sheet slide (`240ms` mở / `190ms` đóng), thay thế hoàn toàn `<Modal animationType="slide">` gốc trên Android. `VoiceWaveform` nội suy `85ms` (`Easing.out(Easing.quad)`) giữa các mẫu metering `90ms`. Tôn trọng `AccessibilityInfo.isReduceMotionEnabled()` (giảm về fade nhanh `90ms` cho sheet và tắt pulse/nội suy chuyển động thừa). |
| **Rendering Efficiency** | Không gọi `setState` tần suất cao để thay đổi thuộc tính layout (`height`, `width`) theo từng mẫu telemetry; lưu bộ đệm trong `useRef` và cập nhật `Animated.Value` đã khởi tạo ổn định. Áp dụng `React.memo` có chọn lọc cho các nhánh giao diện nặng (`CalorieRing`, `DaySummary`, `MealLogCard`, `QuickRepeatList`, `VoiceRecordingSheet`, các wrapper minh họa) kèm callback/`slot` ổn định ở component cha. Bật `fadeDuration={0}` cho ảnh tĩnh đóng gói sẵn qua `require()` trên Android để loại bỏ hiệu ứng fade-in 300ms mặc định (lưu ý: đây là tối ưu cảm giác hiển thị, không loại bỏ chi phí giải mã ảnh). |
