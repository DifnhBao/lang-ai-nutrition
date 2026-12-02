# LẠNG UI/UX Redesign V2 — Phase 2D.2 Walkthrough (`Extended Asset Integration`)

> **Nhánh làm việc:** `feature/ui-ux-redesign-v2` (workspace `D:\code\AI\LANG`; workspace kỹ thuật `D:\code\AI\LANG-main` giữ nguyên bất biến; chưa commit, chưa merge `main`, chưa push remote)  
> **Trạng thái Phase 2C:** **CLOSED — Owner Accepted** (kiểm kê thực tế đủ `58/58` ảnh nguồn: `8` P0 `samples/` + `50` P1 `raw_p1/`).  
> **Trạng thái Phase 2D.2:** **CLOSED — Owner Accepted (02/12/2026)** *(Chủ dự án đã trực tiếp nghiệm thu trên Samsung Galaxy S23 FE; hệ thống minh họa P0/P1 chính thức hoàn thành; sẵn sàng chuyển sang **Phase 5 — AI Confirmation Redesign** sau khi Chủ dự án tạo Git checkpoint).*  
> **Quyết định đã áp dụng:** **D10** (100% PNG RGBA 32-bit Lossless), **D11** (tính trung thực Sống/Chín: `40 Exact / 33 Representative / 7 Intentional Safe Fallback`), **D12** (3 fallback ID mới: `fallback_protein_group`, `fallback_carb_group`, `fallback_pot_clay`).

---

## 1. Số Lượng & Dung Lượng PNG Runtime Thực Tế (`82` PNG · `4.353,9 KB` / `4,25 MB`)

| Nhóm tài nguyên (`apps/mobile/assets/illustrations/`) | Số file | Dung lượng (KB) | Chuẩn xuất | Ghi chú |
|---|---:|---:|---|---|
| **Phase 2D.1 — 18 màu nước (8 P0 + 10 Batch 1)** | 18 | `1.701,5 KB` | 32-bit RGBA Lossless (D08/D09) | **Bảo toàn 100% SHA-256** |
| **Phase 2D.1 — 24 vector nội bộ** (2 Wordmark + Brand leaf + 21 UI icons) | 24 | `35,0 KB` | 32-bit RGBA Lossless | **Bảo toàn 100% SHA-256** |
| **Phase 2D.2 — Batch 2** (`9` ingredients + `fallback_protein_group`) | 10 | `648,0 KB` | `256×256` 32-bit Lossless (D10) | TB `64,8 KB/ảnh`, `outWsemi=0,00%` |
| **Phase 2D.2 — Batch 3** (`10` ingredients + `fallback_carb_group`) | 11 | `646,2 KB` | `256×256` 32-bit Lossless (D10) | TB `58,7 KB/ảnh`, `outWsemi=0,00%` |
| **Phase 2D.2 — Batch 4A** (`9` ingredients) | 9 | `631,2 KB` | `256×256` 32-bit Lossless (D10) | TB `70,1 KB/ảnh`, `outWsemi=0,00%` |
| **Phase 2D.2 — Batch 4B** (`5` ingredients + `4` pots + `fallback_pot_clay`) | 10 | `692,0 KB` | `256×256` 32-bit Lossless (D10) | TB `69,2 KB/ảnh`, `outWsemi=0,00%` |
| **TỔNG RUNTIME HIỆN TẠI (P0 + P1)** | **82 PNG** | **`4.353,9 KB` (`4,25 MB`)** | **100% Lossless (0% quantization)** | **Nằm đúng ngưỡng D08 (`~3,9–4,3 MB`)** |
| Tài nguyên P2 / M6 (hoãn) | 24 PNG | `0 KB` (chưa tích hợp) | — | Tổng phạm vi dự kiến P0/P1/P2: `106` file |

- **Giảm dung lượng trên 40 ảnh mới:** `42.949,0 KB` (`41,94 MB` ảnh nguồn gốc `402–1536px`) → **`2.617,4 KB` (`2,56 MB`)**, giảm **`93,9%`** dung lượng trên đĩa. *(Lưu ý kỹ thuật chính xác: mức giảm `93,9%` là kết quả tổng hợp của việc **thu nhỏ độ phân giải về `256×256px`** kết hợp **nén PNG 32-bit RGBA Lossless (`Paeth + zlib level 9`, 0% quantization)** ở kích thước đích — không đồng nghĩa bảo toàn nguyên vẹn toàn bộ thông tin điểm ảnh của ảnh nguồn độ phân giải cao.)*
- **Registry & Resolver:** **`54` `AvailableIllustrationId`** (`6` dishes + `37` ingredients + `5` pots + `6` fallbacks) · **`82` static `require()`** (`0` dynamic `require()`, `0` tải Internet, `0` P2/M6, `0` `vnlogos Pro`).

---

## 2. Kết Quả Kiểm Tra SHA-256 Trước / Sau Xử Lý

Kiểm chứng tự động trong `scripts/build-illustrations.py --scope 2d2`:
- **`58 / 58` ảnh nguồn** (`docs/design/v2/samples/` 8 file + `docs/design/v2/raw_p1/` 50 file): **`sources_58_sha256_intact = true`** (0 file bị sửa hoặc ghi đè).
- **`42 / 42` PNG runtime Phase 2D.1** (`apps/mobile/assets/illustrations/` cũ): **`existing_42_runtime_sha256_intact = true`** (0 file cũ bị xử lý lại hay thay đổi byte).

---

## 3. Độ Phủ Thực Tế Trên 80 Thực Phẩm `tools/data/foods_v1.csv` (Trước vs. Sau)

Kiểm chứng tự động qua `apps/mobile/tests/illustrationSystem.test.mjs` trên cả **2 đường gọi** (có `source_ref` và chỉ có `name + state` như `DaySummary` / `QuickRepeatList` trên Home):

| Mức độ khớp | Phase 2D.1 (Baseline) | Phase 2D.2 (Thực tế sau D11) | Ghi chú |
|---|---:|---:|---|
| **`Exact`** | `5 / 80` (`6,25%`) | **`40 / 80` (`50,00%`)** | Khớp chính xác thực phẩm & trạng thái Sống/Chín theo ảnh thật |
| **`Representative`** | `3 / 80` (`3,75%`) | **`33 / 80` (`41,25%`)** | Đại diện cùng nhóm nguyên liệu/trạng thái phù hợp (gồm `#8 Cánh gà nướng` → gà chín) |
| **`Intentional Safe Fallback`** | `72 / 80` (`90,00%`) | **`7 / 80` (`8,75%`)** | Toàn bộ 7 ca rơi về `fallback_protein_group` theo **D11.2 & D11.3** |
| **Đồng nhất `source_ref` vs `name + state`** | — | **`80 / 80` (`100%`)** | Home không có `source_ref` vẫn tự hiển thị đúng hình mới |

---

## 4. Bảng Mapping 80 Thực Phẩm (Trước vs. Sau Phase 2D.2)

*(Toàn bộ 80 dòng khớp 100% giữa `tools/data/foods_v1.csv`, `SOURCE_REF_ASSET_MAP` và bước phân giải `name + state` trong `illustrationResolver.ts`; xem chi tiết từng dòng trong [ASSET_MANIFEST.md](ASSET_MANIFEST.md#22-bảng-mapping-chi-tiết-80-thực-phẩm-foods_v1csv).)*

- **Nhóm nâng từ Fallback → Exact (35 dòng mới + 5 dòng P0 = 40 Exact):**
  - Đạm/Trứng/Đậu: `Ức gà luộc`, `Đùi gà có xương`, `Thịt ba chỉ`, `Thịt ba chỉ chín`, `Thịt thăn heo`, `Thịt bò thăn`, `Thịt bò chín`, `Trứng gà ốp la`, `Đậu phụ trắng` (cùng 3 dòng P0: `Ức gà phi lê`, `Trứng gà`, `Trứng gà luộc`).
  - Cá/Hải sản: `Cá basa phi lê`, `Cá hồi phi lê`, `Cá ngừ đóng hộp ngâm nước`, `Cá nục tươi`, `Tôm luộc` *(D11.2)*.
  - Tinh bột & Trái cây: `Gạo tẻ`, `Bún tươi`, `Khoai lang sống`, `Yến mạch cán dẹt`, `Bánh mì trắng Việt Nam`, `Ổi`, `Táo` (cùng 2 dòng P0: `Cơm trắng`, `Chuối tiêu`).
  - Sữa/Gym/Rau/Gia vị: `Sữa tươi không đường`, `Sữa tươi có đường`, `Sữa chua có đường`, `Sữa chua không đường`, `Whey protein`, `Bơ đậu phộng`, `Rau muống sống`, `Rau muống luộc`, `Bông cải xanh sống`, `Cà chua`, `Dưa chuột`, `Dầu ăn thực vật`, `Nước mắm`, `Đường trắng`.
- **Nhóm nâng từ Fallback → Representative (30 dòng mới + 3 dòng P0 = 33 Representative):**
  - Gà sống (`Má đùi gà lọc xương`, `Cánh gà có xương` → `ing_chicken_drumstick`) & Gà chín (`Đùi gà luộc`, `Má đùi gà chín`, **`Cánh gà nướng` D11.1** → `ing_chicken_breast_cooked`).
  - Heo sống (`Nạc vai`, `Đùi heo`, `Thịt heo xay` → `ing_pork_lean`) & Heo chín (`Nạc vai chín`, `Thăn heo chín`, `Đùi heo chín` → `ing_pork_cooked`).
  - Cá sống (`Cá ngừ tươi` → `ing_fish_white_fillet`; `Cá diêu hồng tươi`, `Cá chim tươi` → `ing_fish_whole`).
  - Tinh bột & Sữa & Rau & Gia vị (`Bánh phở tươi`, `Khoai lang luộc`, `Bánh mì nguyên cám`, `Sữa chua Hy Lạp`, `Sữa bắp`, `Sữa đậu nành có/không đường`, `Cải thìa sống/luộc`, `Cải ngọt sống/luộc`, `Bông cải xanh luộc`, `Nước tương`, `Dầu hào`, `Mì chính`, `Hạt nêm`) + 3 dòng P0 (`Lòng trắng trứng gà`, `Trứng vịt`, `Trứng vịt luộc`).
- **Nhóm Intentional Safe Fallback (`7` dòng → `fallback_protein_group`):** xem Mục 6 bên dưới.

---

## 5. Preview Thực Tế Toàn Bộ 40 PNG Runtime Mới

Hai bảng preview được dựng trực tiếp từ **chính 40 PNG runtime sau xử lý** trong `apps/mobile/assets/illustrations/` trên 3 nền (`#F7F5EE` Warm Ivory · `#FCFBF7` Surface · `#214E39` Forest Green) và thang `32 / 44 / 48 / 52 / 58dp`:

1. [phase2d2-01-40-assets-grid.png](previews/phase2d2-01-40-assets-grid.png) — Toàn bộ 40 PNG runtime mới phân theo 4 Batch (`Batch 2`, `Batch 3`, `Batch 4A`, `Batch 4B`) đối chiếu trực tiếp với 6 mẫu chuẩn Phase 2D.1.
2. [phase2d2-02-raw-cooked-and-scales.png](previews/phase2d2-02-raw-cooked-and-scales.png) — 6 cặp đối chiếu Sống/Chín, 3 fallback mới trên 3 nền màu, bộ 5 món Nồi + `fallback_pot_clay` (`58dp`) và thang kích thước `32–58dp`.

---

## 6. Các Trường Hợp Fallback Có Chủ Đích & Composite Dish Guard

### 6.1 7 trường hợp Fallback có chủ đích trong `foods_v1.csv` (D11.2 & D11.3)
| # | Thực phẩm (`state` · `source_ref`) | Asset trả về | Lý do (D11) |
|---:|---|---|---|
| 1 | `Tôm thẻ tươi` (`raw` · `VN-F05`) | `fallback_protein_group` | **D11.2:** Ảnh `shrimp.png` có ngoại quan tôm chín đỏ cam; không dùng cho tôm sống |
| 2 | `Cá basa chín` (`cooked` · `VN-F01C`) | `fallback_protein_group` | **D11.3:** Không dùng ảnh phi lê cá sống (`ing_fish_white_fillet`) cho cá chín |
| 3 | `Cá hồi áp chảo` (`cooked` · `FDC-175168`) | `fallback_protein_group` | **D11.3:** Không dùng ảnh cá hồi sống (`ing_salmon`) cho cá hồi áp chảo |
| 4 | `Cá nục chín` (`cooked` · `VN-F02C`) | `fallback_protein_group` | **D11.3:** Không dùng ảnh cá tươi nguyên con (`ing_fish_whole`) cho cá chín |
| 5 | `Cá diêu hồng chín` (`cooked` · `FDC-175177`) | `fallback_protein_group` | **D11.3:** Không dùng ảnh cá tươi nguyên con (`ing_fish_whole`) cho cá chín |
| 6 | `Cá chim chín` (`cooked` · `VN-F04C`) | `fallback_protein_group` | **D11.3:** Không dùng ảnh cá tươi nguyên con (`ing_fish_whole`) cho cá chín |
| 7 | `Đậu phụ chiên` (`cooked` · `VN-D01C`) | `fallback_protein_group` | **D11.3:** Không dùng ảnh đậu phụ trắng sống (`ing_tofu`) cho đậu phụ chiên |

### 6.2 Composite Dish Guard & Phân biệt từ đồng âm không dấu
- **`Cánh gà` vs `Canh gà`:** Ưu tiên tên gốc giữ dấu (`cánh gà` → gà; `canh gà` → `fallback_meal_bowl`). Khi chuỗi không dấu, chỉ nhận là cánh gà nếu có từ khóa xác định (`co xuong`, `nuong`, `chien`…); chuỗi không dấu mơ hồ `"canh ga"` rơi về `fallback_meal_bowl` an toàn.
- **`Áp chảo` vs `Cháo`:** Cụm `ap chao` không kích guard `'chao'`, trong khi `"Cháo cá"` / `"chao ca"` bị chặn về `fallback_meal_bowl`.
- **`Mì chính` vs `Mì tôm`:** `"Mì chính"` / `"mi chinh"` → `ing_seasoning`; `"Mì tôm"` / `"mi tom"` → `fallback_meal_bowl` (không bao giờ trả `ing_shrimp`).
- **`Bún tươi` / `Bánh phở tươi` / `Bánh mì không nhân` vs `Bánh mì thịt` / `Bánh chuối nướng` / `Canh trứng gà cà chua`:** Tất cả được tách bạch và có unit test riêng.

---

## 7. Kết Quả Kiểm Thử Tự Động & Metro Bundler Android

*(Bằng chứng kiểm thử tự động & đóng gói bundler — **không** thay thế Device Visual QA trên Samsung Galaxy S23 FE.)*

| Hạng mục | Lệnh thực thi | Kết quả | Chi tiết |
|---|---|---|---|
| Shared contract sync | `npm run sync:check` | **PASS** | `6 file(s) in sync across 2 targets.` |
| TypeScript strict (`shared` + `mobile`) | `npm run typecheck` | **PASS** | `0` lỗi |
| Shared nutrition & units | `npm run test:shared` | **PASS** | **27/27 tests**, 0 failures |
| Design System V2 | `node --test apps/mobile/tests/designSystemV2.test.mjs` | **PASS** | **8/8 tests**, 0 failures |
| **Illustration System (82 PNG & D11/D12)** | `node --test apps/mobile/tests/illustrationSystem.test.mjs` | **PASS** | **7/7 suites** (`82` static `require()`, `54` IDs, `80/80` CSV `40/33/7` đồng nhất `source_ref` & `name+state`, D11 raw/cooked, `cánh gà`/`canh gà`, `áp chảo`/`cháo`, `mì chính`/`mì tôm`, 5 pots, D12 category fallbacks, `source_ref` conflict guard) |
| Home Presentation V2 | `node --test apps/mobile/tests/homeRedesign.test.mjs` | **PASS** | **4/4 tests**, 0 failures |
| Voice Metering & State Machine | `node --test apps/mobile/tests/voiceRecordingV2.test.mjs` | **PASS** | **8/8 suites**, 0 failures |
| BottomSheet Motion Lifecycle | `node --test apps/mobile/tests/bottomSheetMotion.test.mjs` | **PASS** | **7/7 tests**, 0 failures |
| **Tổng unit tests** | — | **PASS** | **61/61 tests PASS** (bảo toàn 100% baseline + mở rộng đầy đủ assertions Phase 2D.2) |
| **Metro Android Export** | `npx expo export --platform android --output-dir <temp> --clear` (dọn `<temp>` trong `finally`) | **PASS** | `856 modules`, đóng gói đủ **`82` PNG assets**, `index-b59c0b091ad583681cb5a6f0fb83d8f8.hbc` (`2.911.609` bytes / `2,9 MB`), `EXIT=0`, không đổi native |

---

## 8. Danh Sách File Đã Thay Đổi

| File | Loại | Vai trò |
|---|---|---|
| `scripts/build-illustrations.py` | Chỉnh sửa | Thêm `PHASE_2D2_RASTER_JOBS` (40 ảnh), chế độ `--scope 2d2` bảo toàn SHA-256 58 nguồn & 42 PNG cũ, xuất 2 bảng preview 2D.2 |
| `apps/mobile/assets/illustrations/{ingredients,pots,fallbacks}/*.png` | Tạo mới (`40` file) | 33 ingredients + 4 pots + 3 fallbacks (`256×256` PNG 32-bit Lossless D10) |
| `apps/mobile/assets/illustrations/ATTRIBUTION.md` | Chỉnh sửa | Cập nhật đầy đủ 82/82 tài nguyên `LẠNG Own` |
| `apps/mobile/src/assets/assetRegistry.ts` | Chỉnh sửa | Mở rộng lên 82 static `require()` (`54` `ILLUSTRATION_ASSETS`) |
| `apps/mobile/src/assets/illustrationResolver.ts` | Chỉnh sửa | Mở rộng 54 IDs, bảng `SOURCE_REF_ASSET_MAP` theo D11 (`40/33/7`), phân giải `name + state` cho 80 thực phẩm & 5 Nồi, Composite Dish Guard có dấu |
| `apps/mobile/src/screens/DesignSystemPreviewScreen.tsx` | Chỉnh sửa | Bổ sung **Mục 9 — Phase 2D.2 Extended Illustrations** (`__DEV__` only) |
| `apps/mobile/tests/illustrationSystem.test.mjs` | Chỉnh sửa | Mở rộng kiểm thử 82 `require()`, 80 CSV (`source_ref` + `name+state`), D11/D12 và toàn bộ ca đồng âm / xung đột |
| `docs/design/v2/previews/phase2d2-01-40-assets-grid.png` | Tạo mới | Preview 40 PNG runtime mới trên 3 nền & 4 cỡ |
| `docs/design/v2/previews/phase2d2-02-raw-cooked-and-scales.png` | Tạo mới | Preview 6 cặp Sống/Chín, 3 fallback mới, 5 Nồi & thang `32–58dp` |
| `docs/design/v2/VISUAL_SPEC.md` | Chỉnh sửa | Đồng bộ ngân sách dung lượng D08/D10 (`4,25 MB` cho 82 PNG Lossless) |
| `docs/design/v2/ASSET_MANIFEST.md` | Chỉnh sửa | Đồng bộ bảng 80 thực phẩm theo D11 (`40/33/7`), fallback ID theo D12 và số liệu `82` runtime + `24` P2 = `106` |
| `docs/design/v2/PHASE_2B_REPORT_AND_2C_PLAN.md` | Chỉnh sửa | Phân tách rõ ghi nhận lịch sử Gate Check 2B với trạng thái hiện hành sau Phase 2C & 2D.2 |
| `docs/design/v2/PHASE_2D2_WALKTHROUGH.md` | Tạo mới | Báo cáo nghiệm thu Phase 2D.2 |

---

## 9. Kiểm Tra Tuân Thủ UI Scope Lock & UI Performance

- **Không sửa component Home / Voice / Illustrations:** `HomeScreen.tsx`, `DaySummary.tsx`, `QuickRepeatList.tsx`, `CaptureBar.tsx`, `VoiceRecordingSheet.tsx`, `VoiceWaveform.tsx`, `BottomSheetModal.tsx`, `FoodIllustration.tsx`, `IngredientIllustration.tsx`, `CategoryIllustration.tsx` giữ nguyên 100% — Home tự động hiển thị hình mới qua Registry & Resolver.
- **Bảo toàn tối ưu UI Performance & Motion Polish:** Giữ nguyên `React.memo`, `useMemo`, `fadeDuration={0}`, `useNativeDriver: true`, không preload thừa 82 ảnh, không thêm native dependencies (không cần build lại APK).
- **Không đụng ngoài phạm vi UI:** `tools/data/foods_v1.csv`, `packages/shared/**`, `supabase/**`, `docs/design/v2/problems/KNOWN_ISSUES.md`, `package.json` và workspace `D:\code\AI\LANG-main` hoàn toàn không thay đổi.

---

## 10. Kết Quả Nghiệm Thu Trực Quan Trên Samsung Galaxy S23 FE — PASS (02/12/2026)

Chủ dự án đã kiểm thử trực tiếp trên **Samsung Galaxy S23 FE** và xác nhận toàn bộ tiêu chí nghiệm thu nhanh đều đạt:
- [x] Ứng dụng khởi chạy và đăng nhập bình thường.
- [x] Prototype UI V2 — Mục 9 (40 ảnh mới theo 4 Batch, 6 cặp Sống/Chín, 3 fallback mới trên 3 nền, 5 món Nồi + `fallback_pot_clay` `58dp`, thang `32–58dp`, 6 ca fallback có chủ đích D11): **Đạt**.
- [x] Chất lượng hình minh họa (không viền trắng rác, không khung nền, không méo/cắt): **Đạt**.
- [x] Màn hình `Hôm nay` (`HomeScreen`) tự động hiển thị hình minh họa mới phù hợp ở `Ăn lại nhanh` và `Nhật ký bữa ăn`: **Đạt**.
- [x] Phân biệt thực phẩm Sống/Chín và các trường hợp fallback có chủ đích (D11): **Đạt**.
- [x] Không phát sinh lỗi bố cục; độ mượt và khả năng phản hồi đạt mức mong muốn *(ghi nhận nghiệm thu chủ quan, không tuyên bố 60 FPS hay chỉ số hiệu năng chưa đo)*.
- [x] Voice Recording vẫn hoạt động bình thường trong phạm vi kiểm tra regression nhanh.
- **Kết luận:** Chấp nhận toàn bộ 40 PNG runtime mới và các quyết định **D10, D11, D12**; chính thức đóng **Phase 2D.2 — CLOSED — Owner Accepted (02/12/2026)**.

---

## 11. Giới Hạn & Hạng Mục Pending Được Bảo Toàn

- **Không tuyên bố hiệu năng chưa đo:** Không tuyên bố tăng FPS hay giảm RAM từ việc tích hợp asset; dung lượng tăng `+2,56 MB` trên đĩa (`1,70 MB → 4,25 MB`) theo D08/D10.
- **7 ca fallback D11:** Sẽ chỉ nâng cấp khi có thêm asset riêng ở đợt mở rộng sau (không tạo thêm ảnh trong Phase 2D.2); yêu cầu hiển thị rõ nhãn `[Sống / Chín]` trên `ConfirmationCard` được giữ nguyên cho **Phase 5**.
- **Bảo toàn nguyên vẹn toàn bộ mục Pending QA chưa thực hiện trên S23 FE:**
  - **Phase 1:** `BottomSheetModal` (bàn phím, Back, busy lock), regression chung.
  - **Phase 3:** Chế độ xem macro chi tiết, `Ăn lại nhanh` double-tap, chế độ nhập chữ + bàn phím Android, Camera M5, NetInfo offline, `ExpandChevron` trên `PotsScreen` / `PotCard`, ghi chú active tab cho Phase 9.
  - **Phase 4 & Performance QA:** Đo benchmark FPS chính thức (Dev vs. Release), native metering theo mức âm lượng, rapid open/close, Reduce Motion, handoff modal và toàn bộ checklist tương tác Phase 4.
  - **Known Issues:** Bảo toàn nguyên vẹn `LANG-KI-001` đến `LANG-KI-006` trong [KNOWN_ISSUES.md](problems/KNOWN_ISSUES.md).

---

## 12. Trạng Thái Git & Workspace Sau Triển Khai

- **Workspace:** `D:\code\AI\LANG` · **Branch:** `feature/ui-ux-redesign-v2` (từ commit `2336866`).
- **Workspace kỹ thuật `D:\code\AI\LANG-main` (`main`):** Không chạm bất kỳ file nào.
- **Thao tác Git:** Không tự commit, không push remote, không merge/rebase/reset/stash.
- **Trạng thái đóng:** **`Phase 2D.2 — CLOSED — Owner Accepted (02/12/2026)`** (sẵn sàng chuyển sang **Phase 5 — AI Confirmation Redesign** sau khi Chủ dự án tạo Git checkpoint).
