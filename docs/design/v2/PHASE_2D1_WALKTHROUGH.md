# LẠNG UI/UX Redesign V2 — Phase 2D.1 Walkthrough (`Core Integration`)

> **Nhánh làm việc:** `feature/ui-ux-redesign-v2`  
> **Phạm vi thực hiện:** Phase 2D.1 — Core Integration (theo quyết định đã phê duyệt **D06, D07, D08, D09**).  
> **Ràng buộc đã tuân thủ:** Chưa bắt đầu Phase 3 (Home) hay Phase 4 (Voice); chưa tạo 40 ảnh Batch 2–4B; không sửa DB/API/AI pipeline/logic dinh dưỡng; không thêm native dependency (không build lại APK); không merge `main`; không push remote.

---

## 1. Tài Nguyên Đã Duyệt & Đã Tích Hợp Thực Tế (`42` file PNG · `1.736,5 KB`)

Toàn bộ ảnh gốc (8 mẫu Phase 2B + 10 ảnh Phase 2C Batch 1) được kiểm chứng **giữ nguyên vẹn 100% SHA-256** trước và sau xử lý. Toàn bộ 42 file runtime trong `apps/mobile/assets/illustrations/` được xuất ở chuẩn **PNG 32-bit Lossless** (D08, 0% quantization, 0% kéo giãn).

### 1.1 18 Hình Màu Nước Đã Tích Hợp (`1.701,5 KB`)

| Nguồn gốc (được bảo toàn nguyên vẹn) | File runtime (`apps/mobile/assets/illustrations/...`) | Cỡ xuất (px) | Dung lượng gốc | Dung lượng runtime (Lossless) | Ghi chú xử lý |
|---|---|---|---:|---:|---|
| `samples/01-pho-bo.png` (2B) | `dishes/pho-bo.png` | `256×256` | `1.740,5 KB` | `85,1 KB` | Căn tâm đệm ~8%, `outWsemi=0.00%` |
| `samples/02-uc-ga.png` (2B) | `ingredients/chicken-breast.png` | `256×256` | `1.111,9 KB` | `53,4 KB` | Chỉ dùng cho trạng thái Sống (`raw`) |
| `samples/03-trung.png` (2B) | `ingredients/eggs.png` | `256×256` | `1.349,2 KB` | `68,2 KB` | Trứng nguyên quả & luộc lòng đào |
| `samples/04-com-trang.png` (2B) | `ingredients/white-rice.png` | `256×256` | `1.160,9 KB` | `74,9 KB` | Chỉ dùng cho cơm chín, KHÔNG dùng cho gạo sống |
| `samples/05-chuoi.png` (2B) | `ingredients/banana.png` | `256×256` | `1.111,3 KB` | `46,0 KB` | Căn tâm đệm ~8% |
| `samples/06-thit-kho-trung.png` (2B) | `pots/thit-kho-trung.png` | `256×256` | `2.166,4 KB` | `84,3 KB` | Căn tâm đệm ~8%, bóng alpha nồi tự nhiên |
| `samples/07-phong-canh-ruong-bac-thang.png` (2B) | `editorial/hero-rice-terrace.png` | `600×320` | `1.940,2 KB` | `181,3 KB` | Thu đồng nhất sát phải (0% kéo giãn); chỉ dùng nền sáng |
| `samples/08-canh-la-trang-tri.png` (2B) | `decorations/botanical-sprig.png` | `256×256` | `625,0 KB` | `29,9 KB` | Giữ nguyên góc trên-phải & vùng trống góc dưới-trái |
| `raw_p1/dishes/bun-bo-hue.png` (Batch 1) | `dishes/bun-bo-hue.png` | `256×256` | `1.838,7 KB` | `90,0 KB` | Căn tâm đệm ~8%, `outWsemi=0.00%` |
| `raw_p1/dishes/com-tam.png` (Batch 1) | `dishes/com-tam.png` | `256×256` | `2.164,9 KB` | `84,8 KB` | Căn tâm đệm ~8%, `outWsemi=0.00%` |
| `raw_p1/dishes/com-ga.png` (Batch 1) | `dishes/com-ga.png` | `256×256` | `1.692,0 KB` | `78,1 KB` | Căn tâm đệm ~8%, `outWsemi=0.00%` |
| `raw_p1/dishes/banh-mi-thit.png` (Batch 1) | `dishes/banh-mi-thit.png` | `256×256` | `1.603,9 KB` | `77,6 KB` | Căn tâm đệm ~8%, `outWsemi=0.00%` |
| `raw_p1/dishes/tra-da.png` (Batch 1) | `dishes/tra-da.png` | `256×256` | `1.265,1 KB` | `70,8 KB` | Căn tâm đệm ~8%, `outWsemi=0.00%` |
| `raw_p1/editorial/voice-village-footer.png` (Batch 1) | `editorial/voice-village-footer.png` | **`800×280`** | `1.768,2 KB` | `348,2 KB` | **D09:** Cắt phần trống trên (`cropY=461`), giữ trọn mái cổng & rặng tre, 0% kéo giãn |
| `raw_p1/brand/avatar-nature.png` (Batch 1) | `brand/avatar-nature.png` | `256×256` | `2.803,9 KB` | `129,9 KB` | Full-bleed RGB Lossless (cắt tròn bằng `borderRadius`) |
| `raw_p1/fallbacks/meal-bowl.png` (Batch 1) | `fallbacks/meal-bowl.png` | `256×256` | `2.791,9 KB` | `50,6 KB` | Border-Seeded Flood-Fill + Color Decontamination (`interiorHoles=0`, `outWsemi=0.00%`) |
| `raw_p1/fallbacks/packaged-item.png` (Batch 1) | `fallbacks/packaged-item.png` | `256×256` | `1.478,5 KB` | `62,8 KB` | Border-Seeded Flood-Fill + Color Decontamination (`interiorHoles=0`, `outWsemi=0.00%`) |
| `raw_p1/fallbacks/veg-basket.png` (Batch 1) | `fallbacks/veg-basket.png` | `256×256` | `2.028,5 KB` | `85,6 KB` | Căn tâm đệm ~8%, `outWsemi=0.00%` |

### 1.2 24 Tài Nguyên Vector Nội Bộ Đã Tích Hợp (`35,0 KB`)
- **Wordmark `LẠNG` (đã khóa lựa chọn mặc định cho Home sau nghiệm thu trên S23 FE):**
  - **Biến thể B (chính thức cho Home — typography + mầm lá hữu cơ trên chữ G):** `brand/lang-wordmark.png` (`300×96px`, `7,15 KB`, `variant="leaf"`).
  - Biến thể A (thuần typography — giữ lại trong `assetRegistry.ts` để dự phòng): `brand/lang-wordmark-plain.png` (`300×96px`, `5,45 KB`, `variant="plain"`).
- **Mầm lá độc lập:** `decorations/brand-leaf.png` (`96×96px`, `4,63 KB`).
- **21 UI Icons Monoline (`icons/*.png`, `64×64px` đơn sắc `#FFFFFF` dùng `tintColor`, tổng `17,77 KB`):**
  `tab-home`, `tab-home-fill`, `tab-pot`, `tab-pot-fill`, `tab-user`, `tab-user-fill`, `mic`, `camera`, `keyboard`, `stop`, `sparkles`, `sliders`, `edit`, `check`, `close`, `plus`, `minus`, `chevron-right`, `chevron-down`, `settings`, `torch`.

---

## 2. Tài Nguyên Chưa Sản Xuất (Giữ Nguyên Trạng Thái Chờ)

- **40 hình màu nước P1 thuộc Batch 2, 3, 4A, 4B (hoãn tới sau Phase 4 theo D07):**
  - **Batch 2 (10 file):** `chicken-breast-cooked`, `chicken-drumstick`, `pork-belly`, `pork-cooked`, `pork-lean`, `beef`, `beef-cooked`, `egg-fried`, `tofu`, `fallbacks/protein-group`.
  - **Batch 3 (11 file):** `fish-white-fillet`, `salmon`, `fish-whole`, `canned-tuna`, `shrimp`, `rice-grain`, `fresh-noodles`, `sweet-potato`, `oats`, `bread`, `fallbacks/carb-group`.
  - **Batch 4A (9 file):** `guava`, `apple`, `milk-carton`, `yogurt`, `whey-protein`, `peanut-butter`, `leafy-greens`, `leafy-greens-boiled`, `broccoli`.
  - **Batch 4B (10 file):** `tomato`, `cucumber`, `cooking-oil`, `fish-sauce`, `seasoning`, `pots/ca-kho-to`, `pots/canh-rau`, `pots/canh-chua`, `pots/mon-xao`, `fallbacks/pot-clay`.
- **24 tài nguyên P2 (hoãn tới M6 / mở rộng):** 8 món đặc sản `vnlogos` MIT, 6 line icon văn hóa `vnlogos` MIT, 7 logo siêu thị Trademark, 2 icon tab Tủ đồ, 1 still-life phụ.

---

## 3. Độ Phủ Thực Tế Phase 2D.1 vs. Độ Phủ Dự Kiến (Trên 80 Thực Phẩm `foods_v1.csv`)

- **Độ phủ thực tế hiện tại (Phase 2D.1 — đo tự động qua `illustrationSystem.test.mjs`):**
  - **`Exact`:** **5 / 80 dòng (`6,25%`)** — `Ức gà phi lê (raw)`, `Trứng gà (raw)`, `Trứng gà luộc (cooked)`, `Cơm trắng (cooked)`, `Chuối tiêu (raw)`.
  - **`Representative`:** **3 / 80 dòng (`3,75%`)** — `Lòng trắng trứng gà`, `Trứng vịt`, `Trứng vịt luộc`.
  - **`Safe Category Fallback` (chờ Batch 2–4B):** **72 / 80 dòng (`90,00%`)** — chia về `fallback_meal_bowl`, `fallback_packaged_item`, `fallback_veg_basket`.
  - **Bổ sung ngoài bảng `foods_v1.csv`:** 6 món ăn hoàn chỉnh (`Phở bò`, `Bún bò Huế`, `Cơm tấm`, `Cơm gà`, `Bánh mì thịt`, `Trà đá`) + 1 món Nồi (`Thịt kho trứng`) đều khớp `Exact` qua resolver.
- **Độ phủ dự kiến sau Phase 2D.2 (khi đủ Batch 2–4B):** **`40 Exact (50,00%)` · `40 Representative (50,00%)` · `0 Category Fallback`** trên 80 dòng DB.

---

## 4. Kiến Trúc Mã Nguồn Đã Triển Khai

- **Offline Pipeline:** [scripts/build-illustrations.py](../../../scripts/build-illustrations.py)
- **Asset Registry & Resolver:**
  - [apps/mobile/src/assets/illustrationResolver.ts](../../../apps/mobile/src/assets/illustrationResolver.ts) — Pure TS, kiểm chứng 80/80 `source_ref` duy nhất, chống nhầm Sống/Chín và xung đột alias.
  - [apps/mobile/src/assets/assetRegistry.ts](../../../apps/mobile/src/assets/assetRegistry.ts) — 42 static `require()` tương thích Metro.
  - [apps/mobile/src/assets/index.ts](../../../apps/mobile/src/assets/index.ts)
- **6 Reusable Illustration Components:**
  - [FoodIllustration.tsx](../../../apps/mobile/src/components/illustrations/FoodIllustration.tsx)
  - [IngredientIllustration.tsx](../../../apps/mobile/src/components/illustrations/IngredientIllustration.tsx)
  - [CategoryIllustration.tsx](../../../apps/mobile/src/components/illustrations/CategoryIllustration.tsx)
  - [AppIcon.tsx](../../../apps/mobile/src/components/illustrations/AppIcon.tsx)
  - [BrandWordmark.tsx](../../../apps/mobile/src/components/illustrations/BrandWordmark.tsx)
  - [EditorialIllustration.tsx](../../../apps/mobile/src/components/illustrations/EditorialIllustration.tsx)
- **Prototype Kiểm Chứng (`__DEV__`):** Mục 8 mới trong [DesignSystemPreviewScreen.tsx](../../../apps/mobile/src/screens/DesignSystemPreviewScreen.tsx).
- **Hồ Sơ Nguồn & Giấy Phép:** [apps/mobile/assets/illustrations/ATTRIBUTION.md](../../../apps/mobile/assets/illustrations/ATTRIBUTION.md) (42/42 file là `LẠNG Own`, 0 file `vnlogos Pro`).

---

## 5. Kết Quả Kiểm Thử Tự Động & Kiểm Chứng Metro Bundler

| Hạng mục kiểm thử | Lệnh thực thi | Kết quả |
|---|---|---|
| Đồng bộ shared contracts | `npm run sync:check` | **PASS** (`6 file(s) in sync`) |
| TypeScript strict (shared + mobile) | `npm run typecheck` | **PASS** (`0` lỗi) |
| Unit tests logic dinh dưỡng & đơn vị | `npm run test:shared` | **PASS** (`27/27`) |
| Unit tests Design System V2 | `node --test apps/mobile/tests/designSystemV2.test.mjs` | **PASS** (`8/8`) |
| Unit tests Asset Registry & Resolver | `node --test apps/mobile/tests/illustrationSystem.test.mjs` | **PASS** (`5/5` — 42 file tồn tại, 80/80 `source_ref` duy nhất, Sống/Chín, xung đột alias, fallback) |
| **Metro Bundler thực tế (Android)** | `npx expo export --platform android --clear` (xuất thư mục tạm rồi dọn) | **PASS** (`800 modules`, đóng gói đủ **`42` file PNG**, `index-*.hbc` `2,8 MB`) |

---

## 6. Giới Hạn Kỹ Thuật & Trạng Thái Verified / Pending

### Giới hạn kỹ thuật ghi nhận trung thực
1. **Script offline phụ thuộc Windows:** `scripts/build-illustrations.py` dùng `.NET System.Drawing` và `msedge.exe` headless trên Windows (không thêm dependency vào runtime mobile; nếu chạy trên macOS/Linux cần thay bằng `resvg`/`Sharp`).
2. **Nền sáng cho `hero-rice-terrace.png`:** Lớp sương mờ của phong cảnh chỉ phù hợp đặt trên nền sáng Warm Ivory (`#F7F5EE`).
3. **Wordmark `LẠNG`:** Chủ dự án đã duyệt trực tiếp trên Samsung Galaxy S23 FE và **chính thức khóa Biến thể B (`variant="leaf"`, có mầm lá trên chữ G)** làm mặc định cho Home; Biến thể A (`plain`) vẫn được giữ nguyên trong `assetRegistry.ts`.
4. **Chưa đo thực tế tốc độ nhận biết hình ảnh trên người dùng:** Không ghi nhận bất kỳ số liệu định lượng nào chưa đo thực tế.

### Bảng Trạng Thái Verified / Pending
- **VERIFIED (Automated + Preview Render):**
  - Pipeline xử lý 18 ảnh màu nước + 24 vector Lossless, SHA-256 ảnh gốc giữ nguyên 100%.
  - Tách nền `meal-bowl.png` và `packaged-item.png` sạch trên preview `#F7F5EE` / `#FCFBF7` / `#214E39`, `interiorHoles=0`.
  - `sync:check`, `typecheck`, `40/40` unit tests, và **Metro Android export thực tế (`42` assets)**.
- **VERIFIED — Nghiệm thu trực quan Mục 8 Prototype UI V2 trên Samsung Galaxy S23 FE (Chủ dự án xác nhận qua screenshot thực tế):**
  - [x] Wordmark **LẠNG** (chọn khóa **Biến thể B** có mầm lá trên chữ G cho Home; giữ Biến thể A trong registry), avatar thiên nhiên và brand leaf: **Đạt**.
  - [x] 21 UI Icons đơn sắc (`tintColor`): **Đạt**.
  - [x] 14 hình minh họa ở kích thước `32–58dp`: **Đạt**.
  - [x] Hai hình fallback sau tách nền (`meal-bowl`, `packaged-item`) trên 3 nền màu (Ivory / Surface / Forest): **Đạt**.
  - [x] Phong cảnh (`hero-rice-terrace`, `voice-village-footer` `800×280px`) và cành lá (`botanical-sprig`): **Đạt**.
  - [x] Các trường hợp Asset Mapping và Sống/Chín trong Prototype: **Đạt**.
  - **Kết luận đóng Phase 2D.1:** Chủ dự án chấp nhận chất lượng hiển thị thực tế của hệ thống tài nguyên và phê duyệt chuyển sang **Phase 3 — Home Redesign**.
- **PENDING — Bảo toàn nguyên vẹn từ Phase 1 (`PHASE_1_WALKTHROUGH.md`) & Các tương tác chưa kiểm chứng:**
  - Các tinh chỉnh trực quan hậu refinement Phase 1 (`CalorieRing`, bóng đổ `SurfaceCard`).
  - Tương tác động `BottomSheetModal` (bàn phím, nút Back Android, khóa `busy=true`).
  - Regression đầy đủ các luồng và màn hình sản phẩm (`Home`, `Pots`, `Profile`, `Voice`, `Confirmation`, `Camera/Label M5`) — không tự đánh dấu PASS trước khi được kiểm thử trực tiếp trên thiết bị ở các phase tương ứng.

---

## 7. Hướng Dẫn Kiểm Chứng Trên Samsung Galaxy S23 FE

1. Khởi chạy Expo Dev Client từ thư mục `apps/mobile`:
   ```powershell
   cd d:\code\AI\LANG\apps\mobile
   npx expo start --dev-client
   ```
   *(Thêm `--tunnel` nếu điện thoại không kết nối trực tiếp được LAN).*
2. Mở ứng dụng **LẠNG** trên Samsung Galaxy S23 FE → vào tab **Hồ sơ** → **Kiểm tra kết nối** → bấm **Prototype UI V2**.
3. Cuộn xuống **Mục 8 — Illustration System V1 (Phase 2D.1)** và rà soát 6 mục con `8.1` → `8.6`.
4. Xác nhận nhanh các luồng hiện tại (Home, Nồi, Hồ sơ) vẫn hoạt động bình thường không lỗi Metro hay runtime.
