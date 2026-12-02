# LẠNG Illustration System V1 — Báo Cáo Nghiệm Thu Phase 2B & Kế Hoạch Sản Xuất Phase 2C

> **Đợt nâng cấp:** LẠNG UI/UX Redesign V2 — Modern Vietnamese Nutrition  
> **Hệ thống minh họa:** LẠNG Illustration System V1  
> **Phong cách mỹ thuật đã khóa (Style Lock):** **Warm Editorial Watercolor — Vietnamese Organic × Premium Lifestyle**  
> **Chuẩn tham chiếu gốc:** 8 hình mẫu đã được Chủ dự án tạo và phê duyệt tại `docs/design/v2/samples/` (bảo toàn nguyên vẹn 100%).  
> **Trạng thái Phase 2B:** **CLOSED — Owner Accepted**.  
> **Trạng thái Phase 2C:** **CLOSED — Owner Accepted** *(đã nghiệm thu đủ 50/50 ảnh nguồn P1 tại `docs/design/v2/raw_p1/`; tổng nguồn xác nhận thực tế 58/58 file gồm 8 P0 + 50 P1).*  
> **Trạng thái Phase 2D.2:** **CLOSED — Owner Accepted (02/12/2026)** *(toàn bộ 58/58 ảnh nguồn đã tích hợp thành 82 PNG runtime ~4,25 MB và được Chủ dự án nghiệm thu trên Samsung Galaxy S23 FE — xem [PHASE_2D2_WALKTHROUGH.md](PHASE_2D2_WALKTHROUGH.md)).*

---

## 1. Khóa Phong Cách Mỹ Thuật & Hiệu Chỉnh Hồ Sơ Asset Manifest

### 1.1 Quyết định khóa phong cách (Style Lock)
- **Chuẩn chính thức:** 8 hình minh họa màu nước hữu cơ tại `docs/design/v2/samples/` được khóa làm **Style Anchor** cho toàn bộ các đợt sản xuất tài nguyên tiếp theo.
- **Phân tầng nguồn tài nguyên:**
  1. **`LẠNG Own` (Chủ đạo — P0 & P1):** Toàn bộ món ăn Việt phổ biến hằng ngày, nguyên liệu cốt lõi (có tách riêng Sống/Chín cho nhóm tần suất cao), món Nồi cơm nhà, phong cảnh Việt Nam, cành lá trang trí, avatar mặc định, fallback illustrations và bộ UI icons đơn sắc.
  2. **`vnlogos (MIT)` (Mở rộng có chọn lọc — P2):** 8 món đặc sản vùng miền ít gặp (`logos/dishes/*.svg`) và 6 line icon văn hóa (`logos/lines/*.svg`) tại commit `0c093f7b2058ba75442d728a8084d17a8235b382`. Giấy phép MIT nguyên văn đã được lưu trữ tại [VNLOGOS_MIT_LICENSE.md](VNLOGOS_MIT_LICENSE.md).
  3. **`vnlogos (Trademark)` (Nhận diện nguồn hóa đơn M6 — P2):** 7 logo siêu thị (`logos/brands/*.png`), chỉ dùng cho mục đích định danh nguồn mua hàng (nominative use), không thuộc phạm vi MIT.
  4. **Vùng cấm tuyệt đối:** `vnlogos/site/pro/**` (*vnlogos Pro · Di sản*, có watermark, trả phí `All Rights Reserved`) — sử dụng `0` file.

### 1.2 Kết quả kiểm đếm tự động [ASSET_MANIFEST.md](ASSET_MANIFEST.md)
Đã chạy script đối soát tự động trên toàn bộ `tools/data/foods_v1.csv` (80 dòng) và 9 bảng danh mục trong `ASSET_MANIFEST.md`:
- **Thống kê độ phủ trên 80 thực phẩm có sẵn trong DB:**
  - **`Exact` (Khớp chính xác thực phẩm & trạng thái Sống/Chín đặc trưng):** **40 / 80 dòng (`50,00%`)** *(tăng từ 36 lên 40 nhờ tách bổ sung 5 asset trạng thái Chín cho nhóm tần suất cao: `chicken-breast-cooked`, `pork-cooked`, `beef-cooked`, `egg-fried`, `leafy-greens-boiled`).*
  - **`Representative` (Hình đại diện cùng nguyên liệu gốc):** **40 / 80 dòng (`50,00%`)**.
  - **`Category Fallback` trên 80 dòng DB:** **0 / 80 dòng (`0,00%`)** *(6 hình `fallbacks/*` phục vụ món riêng user tự tạo, nhãn dinh dưỡng M5 `source='label'` và `ai_estimate` ngoài DB — bảo đảm 0% emoji).*
- **Quy tắc bất biến về trạng thái Sống / Chín:** Hình minh họa chỉ hỗ trợ nhận diện trực quan nhanh, **tuyệt đối không thay thế nhãn `[Sống ⇄ / Chín ⇄]`**, khối lượng gram hay cờ nguồn dữ liệu trên giao diện `ConfirmationCard`.
- **Tổng hợp số lượng file chính xác (Dự kiến vs. Thực tế):**
  - **Tổng quy mô toàn hệ thống (V1 + M6):** **105 file PNG** (mỗi biến thể UI icon `outline` và `fill` được đếm thành file riêng biệt: 29 file trong nhóm `icons/`).
  - **Nhóm ưu tiên P0 + P1 (cần cho Phase 3 → Phase 7):** **81 file PNG**, gồm:
    - **Đã có thực tế & kiểm chứng xong ở Phase 2B (`P0`):** **8 file** (`docs/design/v2/samples/`).
    - **Cần tạo bằng ChatGPT Image Generation ở Phase 2C (`P1 Watercolor`):** **50 file** (chia thành 5 batch bên dưới).
    - **Tạo bằng Vector hình học nội bộ ở Phase 2D (`P1 Vector UI & Brand`):** **23 file** (`21` UI icons `64×64` trắng `#FFFFFF` dùng `tintColor` + `brand/lang-wordmark.png` + `decorations/brand-leaf.png` — Chủ dự án không cần tạo bằng ChatGPT).
  - **Nhóm P2 hoãn tới M6 / mở rộng:** **24 file PNG** (`8` dishes MIT + `6` cultural lines MIT + `2` pantry tab icons + `1` pots still-life + `7` merchant logos).

---

## 2. Kiểm Tra Kỹ Thuật & Xử Lý Thử Nghiệm 8 Hình Mẫu (`samples/` → `samples_processed/`)

> **Bảo toàn file gốc:** Toàn bộ 8 file trong `docs/design/v2/samples/` được giữ nguyên vẹn 100% (đã kiểm chứng khớp mã băm SHA-256 trước và sau xử lý). Bản xử lý thử nghiệm được xuất sang thư mục tách biệt `docs/design/v2/samples_processed/` bằng thuật toán lấy mẫu **Premultiplied-Alpha (`Format32bppPArgb` HighQualityBicubic)** chống viền xám rìa alpha + nén **32-bit RGBA Lossless (`Paeth + zlib level 9`)** không suy hao chất lượng.

| # | Tên file gốc (`docs/design/v2/samples/`) | Cỡ gốc (px) | Hệ màu & Kênh Alpha | Tỷ lệ Pixel trong suốt / Bán trong suốt / Rìa trắng (`A∈16..239`) | Vùng nội dung (`bbox` gốc) | Cỡ đích thử nghiệm (`samples_processed/`) | Quy tắc giữ tỷ lệ (0% kéo giãn) | Dung lượng gốc | Dung lượng sau tối ưu Lossless | Giảm (%) |
|---:|---|---|---|---|---|---|---|---|---:|---:|
| 1 | `01-pho-bo.png` | `1254×1254` | 32-bit RGBA | `51,0%` / `4,0%` / **`0,3%`** | `(100,180)–(1140,1120)` | `256×256` | Căn tâm chuẩn 1:1, đệm an toàn ~8% | `1.740,5 KB` | **`84,6 KB`** | `-95,1%` |
| 2 | `02-uc-ga.png` | `1254×1254` | 32-bit RGBA | `62,6%` / `5,0%` / **`0,2%`** | `(110,280)–(1140,1000)` | `256×256` | Căn tâm chuẩn 1:1, đệm an toàn ~8% | `1.111,9 KB` | **`52,0 KB`** | `-95,3%` |
| 3 | `03-trung.png` | `1254×1254` | 32-bit RGBA | `57,8%` / `5,6%` / **`0,1%`** | `(130,190)–(1030,1110)` | `256×256` | Căn tâm chuẩn 1:1, đệm an toàn ~8% | `1.349,2 KB` | **`54,7 KB`** | `-95,9%` |
| 4 | `04-com-trang.png` | `1254×1254` | 32-bit RGBA | `63,6%` / `4,2%` / **`0,2%`** | `(180,280)–(1050,1080)` | `256×256` | Căn tâm chuẩn 1:1, đệm an toàn ~8% | `1.160,9 KB` | **`54,9 KB`** | `-95,3%` |
| 5 | `05-chuoi.png` | `1254×1254` | 32-bit RGBA | `64,2%` / `6,0%` / **`0,1%`** | `(80,180)–(1170,1050)` | `256×256` | Căn tâm chuẩn 1:1, đệm an toàn ~8% | `1.111,3 KB` | **`49,4 KB`** | `-95,6%` |
| 6 | `06-thit-kho-trung.png` | `1254×1254` | 32-bit RGBA | `39,9%` / `12,7%` / **`0,0%`** | `(50,190)–(1190,1170)` | `256×256` | Căn tâm chuẩn 1:1, bóng đổ nồi mượt | `2.166,4 KB` | **`98,3 KB`** | `-95,5%` |
| 7 | `07-phong-canh-ruong-bac-thang.png` | `1536×1024` (`1,5:1`) | 32-bit RGBA | `25,6%` / `40,0%` / **`0,7%`** | `(120,112)–(1524,944)` | `600×320` (`1,875:1`) | Thu đồng nhất `1536×1024 → 480×320` đặt sát lề phải khung `600×320` (**0px cắt xén, 0% bóp méo**, giữ trọn vùng mờ trái) | `1.940,2 KB` | **`180,2 KB`** | `-90,7%` |
| 8 | `08-canh-la-trang-tri.png` | `1254×1254` | 32-bit RGBA | `83,8%` / `8,5%` / **`0,3%`** | `(390,0)–(1250,1010)` | `256×256` | Thu nguyên khung 1:1 để bảo toàn gốc cành bám sát góc trên-phải và 55% vùng trống góc dưới-trái | `625,0 KB` | **`29,7 KB`** | `-95,2%` |
| — | **TỔNG 8 FILE MẪU** | — | — | — | — | — | — | **`11.205,4 KB`** (`~10,94 MB`) | **`603,8 KB`** (`~0,59 MB`) | **`-94,6%`** |

### Đánh giá chuyên môn về chất lượng kỹ thuật 8 mẫu
1. **Không có viền trắng rác (Zero White Halo):** Cả 7 mẫu tách nền (`01`–`06`, `08`) đều có tỷ lệ bán trong suốt rìa sáng `< 0,3%` — khi đặt thử lên cả nền kem `#F7F5EE`, thẻ `#FCFBF7` lẫn nền tối `#214E39` đều sạch tuyệt đối, bóng đổ dưới đáy bát/nồi là bóng alpha ấm tự nhiên.
2. **Lưu ý kỹ thuật duy nhất với Mẫu #7 (`07-phong-canh-ruong-bac-thang.png`):** Ảnh dùng lớp sương mù màu trắng kem bán trong suốt (`40,0%` diện tích ảnh) để tan dần sang trái và xuống đáy. Trên nền `#F7F5EE` (Warm Ivory) và `#FCFBF7`, lớp sương này hòa quyện cực kỳ tự nhiên đúng chất tranh thủy mặc/màu nước trong Reference 01. **Quy tắc sử dụng:** Chỉ đặt Mẫu #7 trên nền sáng Warm Ivory/Surface, không bao giờ đặt lên nền tối (nếu có Dark Mode ở v2 tương lai sẽ tắt hoặc thay lớp phủ).

---

## 3. Kết Quả Kiểm Chứng Thị Giác (Visual Previews)

Hai bảng kiểm chứng trực quan đã được xuất tại:
- [docs/design/v2/previews/phase2b-01-scale-and-phobo-comparison.png](previews/phase2b-01-scale-and-phobo-comparison.png)
- [docs/design/v2/previews/phase2b-02-ui-contexts-preview.png](previews/phase2b-02-ui-contexts-preview.png)

### Kết luận từ 3 bài kiểm chứng:
1. **Độ rõ nét theo chuỗi kích thước `32dp · 44dp · 48dp · 52dp · 58dp`:**
   - Ở `58dp` (`PotCard`) và `52dp` (`ConfirmationCard`): chi tiết sợi phở, vân mỡ thịt kho, lòng đào trứng gà và thớ ức gà thể hiện sắc nét, sang trọng.
   - Ở `48dp` (`Home Meal Card`) và `44dp` (`Pantry / Ingredient Row`): hình khối tổng thể và màu đặc trưng tách biệt hoàn toàn khỏi nền thẻ `#FCFBF7`.
   - Ở `32dp` (`QuickRepeatList` chip ngang): cả 6 món/nguyên liệu vẫn nhận diện ngay lập tức trong `< 0,5 giây` nhờ silhouette gọn và độ tương phản ấm.
2. **Đối chiếu trực tiếp `Phở bò` LẠNG Watercolor (`01-pho-bo.png`) vs `vnlogos/pho-bo.svg`:**
   - Bản màu nước của LẠNG lấp đầy ~84% khung `48dp` bằng lòng tô phở nóng ấm, viền gốm xanh rêu ăn nhập tuyệt đối với bảng màu `Forest Green #214E39` và `Warm Ivory #F7F5EE`.
   - Bản `vnlogos/pho-bo.svg` bị mất ~30% chiều cao phía trên cho nét khói xám và đôi đũa nên lòng bát bị thu nhỏ ở `48dp`, đồng thời viền bát xanh đen `#1C2541` mang sắc thái icon phẳng khác biệt rõ với mockup. Quyết định ưu tiên màu nước riêng của LẠNG cho toàn bộ món ăn chính là hoàn toàn xác đáng.
3. **Kiểm chứng trong 6 ngữ cảnh UI thực tế:**
   - `Home Meal Log` (`48dp`), `Quick Repeat` (`32dp`), `AI Confirmation` (`52dp` kèm nhãn `Chín ⇄` tách bạch), `PotCard` (`58dp`), `Home Hero Landscape` (`07` góc trên phải sau tiêu đề `Hôm nay`) và `Bottom Sheet Botanical Decoration` (`08` góc trên phải hộp thoại) đều khớp bố cục và tỷ lệ thị giác với Reference 01 & Reference 02.

---

## 4. Kế Hoạch Sản Xuất Phase 2C — Danh Sách 50 Asset P1 & Bộ Prompt Theo Batch

> **Phạm vi Phase 2C:** Chỉ sản xuất **50 hình màu nước P1 còn thiếu** (không làm lại 8 mẫu P0 đã duyệt; không cần tạo 23 UI icon/wordmark vector vì Antigravity sẽ sinh chuẩn xác ở Phase 2D; hoãn toàn bộ 24 tài nguyên P2/M6).

### 4.1 Quy ước thư mục nhận file gốc từ Chủ dự án ở Phase 2C
Để giữ tách bạch với 8 mẫu chuẩn ở `samples/`, toàn bộ ảnh gốc ChatGPT tạo ở Phase 2C sẽ được lưu vào:
`docs/design/v2/raw_p1/<group>/<filename>.png`  
*(Ví dụ: `docs/design/v2/raw_p1/dishes/bun-bo-hue.png`, `docs/design/v2/raw_p1/ingredients/chicken-breast-cooked.png`).*  
Ở Phase 2D, script đóng gói của Antigravity sẽ tự động kiểm tra kênh alpha, thu chuẩn không bóp méo về `256×256` / `800×120` và xuất sang `apps/mobile/assets/illustrations/`.

### 4.2 Khối Prompt Khóa Phong Cách Dùng Chung (Master Style-Anchor Header)
> **Cách dùng hiệu quả nhất trên ChatGPT:** Trong mỗi phiên chat cho từng Batch, hãy **đính kèm (upload) 2–3 file ảnh gốc trong `docs/design/v2/samples/`** theo gợi ý của từng Batch bên dưới, dán **Master Style-Anchor Header** này ở đầu cuộc hội thoại, sau đó gửi lần lượt từng prompt con (hoặc yêu cầu tạo từng ảnh một).

```text
You are illustrating assets for the "LẠNG" Vietnamese nutrition mobile app.
Strictly match the EXACT art style, brushwork, warm editorial palette, line delicacy, ceramic rim tones, and soft natural base contact shadow of the attached reference images ("Warm Editorial Watercolor — Vietnamese Organic × Premium Lifestyle").

MANDATORY TECHNICAL RULES FOR EVERY IMAGE (unless explicitly overridden):
1. Output format: PNG with 100% TRUE TRANSPARENT BACKGROUND (alpha = 0 everywhere outside the subject and its tiny soft contact shadow). No white background box, no cream paper background, no checkerboard baked in, no white halo fringe.
2. Square 1:1 composition, single centered subject occupying ~78–84% of canvas, ~8–10% transparent safe margin on all 4 sides so nothing is clipped.
3. Three-quarter elevated angle (~35–45 degrees), clean silhouette instantly legible when scaled down to 32px–52px on a #FCFBF7 card.
4. Soft warm hand-painted watercolor washes with subtle fine organic sepia/olive ink accents; appetizing, natural, minimalist; NO harsh black cartoon outlines, NO glossy 3D plastic render, NO text, NO watermarks, NO brand logos, NO chopsticks sticking out wide beyond the bowl.
```

---

### Batch 1 — Mở Khóa Phase 3 (Home) & Phase 4 (Voice) + Core Fallbacks (10 file)
- **Mục tiêu ưu tiên số 1:** Đủ toàn bộ món ăn xuất hiện trên Home/Mockup, chân trang làng quê của `VoiceRecordingSheet`, avatar mặc định trên Header/Profile và 3 fallback nền tảng.
- **Ảnh mẫu đính kèm vào ChatGPT để khóa style:** `01-pho-bo.png`, `04-com-trang.png`, `07-phong-canh-ruong-bac-thang.png`.

| STT | Đường dẫn lưu file gốc (`docs/design/v2/raw_p1/...`) | Cỡ đích (2D) | Prompt chi tiết dùng kèm Master Style-Anchor Header |
|---:|---|---|---|
| 1.1 | `dishes/bun-bo-hue.png` | `256×256` | `Vietnamese Bún bò Huế in a warm cream ceramic bowl with a subtle muted sage-green rim: rich warm reddish-amber lemongrass broth, thick round white rice noodles, tender sliced beef shank, a piece of Huế pork sausage, fresh green scallions and herbs on top. True transparent PNG background, centered 1:1.` |
| 1.2 | `dishes/com-tam.png` | `256×256` | `Vietnamese Cơm tấm sườn bì chả on a warm cream ceramic plate: fluffy broken white rice, caramelized golden-brown grilled pork chop, neat shredded pork skin (bì), steamed egg meatloaf slice (chả trứng), small cucumber slices and pickled carrot/daikon, tiny scallion oil garnish. True transparent PNG background, centered 1:1.` |
| 1.3 | `dishes/com-ga.png` | `256×256` | `Vietnamese Cơm gà (Hội An / cơm gà xối mỡ style) on a warm cream ceramic plate: fragrant soft golden-turmeric rice, tender golden-skin chicken pieces/shreds, a few fresh Vietnamese coriander leaves (rau răm) and thinly sliced red chili. True transparent PNG background, centered 1:1.` |
| 1.4 | `dishes/banh-mi-thit.png` | `256×256` | `Classic Vietnamese Bánh mì thịt: a crisp golden-crust airy Vietnamese baguette split lengthwise, filled neatly with savory grilled pork slices, pâté hint, pickled carrot & daikon ribbons, cucumber strip, and fresh cilantro sprigs. Compact diagonal 1:1 framing, true transparent PNG background.` |
| 1.5 | `dishes/tra-da.png` | `256×256` | `Vietnamese iced tea (Trà đá) in a clean classic short faceted clear glass filled with clear golden-amber green tea, translucent ice cubes, and one tiny fresh green tea leaf garnish on the rim. Warm watercolor glass reflections, true transparent PNG background, centered 1:1.` |
| 1.6 | `editorial/voice-village-footer.png` | `800×120` *(Tạo ngang `1536×1024`)* | **[OVERRIDE ASPECT RATIO — Wide Landscape `1536×1024`]:** `Horizontal bottom-border watercolor vignette of peaceful Vietnamese countryside: gentle calm river, lush green rice paddies, bamboo grove, and a small traditional Vietnamese wooden pavilion/gate nestled among trees on the right-hand side (matching the style of 07-phong-canh-ruong-bac-thang.png). IMPORTANT: Anchor the landscape along the bottom 35% of the canvas; the top 60% MUST fade smoothly into 100% pure transparent alpha (A=0) with no hard edge so it sits seamlessly at the bottom of a mobile bottom sheet.` |
| 1.7 | `brand/avatar-nature.png` | `256×256` *(Solid)* | **[OVERRIDE BACKGROUND — Full Bleed Solid Watercolor]:** `Square 1:1 serene Vietnamese organic landscape portrait designed to be cropped into a circular user avatar: warm golden-cream sunlit sky, soft mist, layered green hills, a graceful bamboo tree on the left and gentle rice terrace curves below. Full-canvas painted background (no transparency needed), warm sage, olive, and sand palette.` |
| 1.8 | `fallbacks/meal-bowl.png` | `256×256` | `Minimalist generic Vietnamese meal illustration: an elegant handcrafted warm cream-and-sand ceramic rice bowl with a subtle sage rim resting beside a clean porcelain spoon on a tiny woven rattan coaster, gentle warm steam wisp. Used as a clean generic meal icon. True transparent PNG background, centered 1:1.` |
| 1.9 | `fallbacks/packaged-item.png` | `256×256` | `Minimalist unbranded healthy packaged food container/jar in warm cream matte paperboard & glass with a muted forest-green lid and a tiny abstract nutrition-grid motif (NO text, NO letters, NO numbers, NO brand logo). Clean editorial watercolor, true transparent PNG background, centered 1:1.` |
| 1.10 | `fallbacks/veg-basket.png` | `256×256` | `Handwoven Vietnamese bamboo basket filled neatly with fresh organic produce: crisp green leafy vegetables, two ripe red tomatoes, a scallion bunch, and a cucumber. Warm editorial watercolor, compact 1:1 silhouette, true transparent PNG background.` |

---

### Batch 2 — Mở Khóa Phase 5 (Confirmation): Nhóm Đạm Thịt, Trứng & Đậu Tần Suất Cao (10 file)
- **Mục tiêu:** Phủ kín nhóm thực phẩm giàu đạm số 1 của người tập gym, bao gồm **tách riêng hình Sống (`raw`) và Chín (`cooked`)** cho ức gà, thịt heo, thịt bò và trứng ốp la.
- **Ảnh mẫu đính kèm vào ChatGPT để khóa style:** `02-uc-ga.png`, `03-trung.png`, `06-thit-kho-trung.png`.

| STT | Đường dẫn lưu file gốc (`docs/design/v2/raw_p1/...`) | Cỡ đích (2D) | Prompt chi tiết dùng kèm Master Style-Anchor Header |
|---:|---|---|---|
| 2.1 | `ingredients/chicken-breast-cooked.png` | `256×256` | `Cooked poached/seared skinless chicken breast sliced cleanly on a small warm cream ceramic dish: tender moist ivory-white slices with subtle golden sear on the edge and a tiny fresh cilantro leaf. Clearly distinct from raw pink chicken. True transparent PNG background, centered 1:1.` |
| 2.2 | `ingredients/chicken-drumstick.png` | `256×256` | `Two fresh clean organic chicken drumsticks arranged neatly side-by-side with natural warm ivory-pink skin tone and a small rosemary/herb sprig. Appetizing clean editorial watercolor, true transparent PNG background, centered 1:1.` |
| 2.3 | `ingredients/pork-belly.png` | `256×256` | `A neat rectangular cut of fresh raw Vietnamese pork belly (thịt ba chỉ sống) showing clean distinct layers of rosy lean meat and creamy white fat, accompanied by one small green scallion stem. Clean appetizing watercolor, true transparent PNG background, centered 1:1.` |
| 2.4 | `ingredients/pork-cooked.png` | `256×256` | `Sliced boiled Vietnamese pork (thịt heo luộc chín) arranged neatly in a fan on a small cream ceramic plate: tender ivory-white cooked lean and translucent skin slices with a tiny pinch of sliced red chili and herb leaf. True transparent PNG background, centered 1:1.` |
| 2.5 | `ingredients/pork-lean.png` | `256×256` | `Fresh raw lean pork tenderloin/loin (thịt thăn heo sống): one neat rosy-pink lean roast cut with two clean slices beside it, minimal fat, fresh culinary look. Warm watercolor, true transparent PNG background, centered 1:1.` |
| 2.6 | `ingredients/beef.png` | `256×256` | `Fresh raw lean beef tenderloin/sirloin cut (thịt bò thăn sống): rich ruby-red lean beef piece with two neat thin slices for Vietnamese stir-fry/phở, subtle marbling, tiny green herb accent. Clean watercolor, true transparent PNG background, centered 1:1.` |
| 2.7 | `ingredients/beef-cooked.png` | `256×256` | `Cooked tender seared/stir-fried Vietnamese beef slices (thịt bò chín) arranged neatly on a small warm sand-colored ceramic dish: warm savory brown exterior, juicy tender center, light black pepper specs and a scallion garnish. True transparent PNG background, centered 1:1.` |
| 2.8 | `ingredients/egg-fried.png` | `256×256` | `A sunny-side-up fried egg (trứng gà ốp la): glossy warm golden-orange yolk in the center, tender white egg white with a delicate golden crispy lace edge, a tiny sprinkle of black pepper and chopped green scallion. True transparent PNG background, centered 1:1.` |
| 2.9 | `ingredients/tofu.png` | `256×256` | `Two neat blocks of fresh Vietnamese white soft/firm tofu (đậu phụ trắng) with creamy ivory texture on a small bamboo leaf / ceramic saucer with a tiny chopped scallion garnish. True transparent PNG background, centered 1:1.` |
| 2.10 | `fallbacks/protein-group.png` | `256×256` | `Clean minimalist high-protein food group icon: a small warm cream ceramic platter holding a neat cooked chicken slice, half a soft-boiled egg, and a small tofu cube in harmonious balance. True transparent PNG background, centered 1:1.` |

---

### Batch 3 — Mở Khóa Phase 5 (Confirmation): Cá Hải Sản & Tinh Bột Cốt Lõi (11 file)
- **Mục tiêu:** Phủ kín nhóm cá/tôm và toàn bộ nguồn tinh bột trong `foods_v1.csv` (gạo, bún/phở tươi, khoai lang, yến mạch, bánh mì).
- **Ảnh mẫu đính kèm vào ChatGPT để khóa style:** `02-uc-ga.png`, `04-com-trang.png`, `05-chuoi.png`.

| STT | Đường dẫn lưu file gốc (`docs/design/v2/raw_p1/...`) | Cỡ đích (2D) | Prompt chi tiết dùng kèm Master Style-Anchor Header |
|---:|---|---|---|
| 3.1 | `ingredients/fish-white-fillet.png` | `256×256` | `A clean boneless white fish fillet (cá basa phi lê): pearly ivory-pink fresh fillet resting neatly with a thin slice of green lime and a dill/coriander sprig. True transparent PNG background, centered 1:1.` |
| 3.2 | `ingredients/salmon.png` | `256×256` | `A thick fresh salmon fillet portion (cá hồi phi lê): vibrant natural coral-orange flesh with clean white marbling lines and silver skin edge, accompanied by a tiny lemon wedge. True transparent PNG background, centered 1:1.` |
| 3.3 | `ingredients/fish-whole.png` | `256×256` | `One clean whole fresh Vietnamese market fish (cá nục / cá diêu hồng) resting diagonally on a small piece of green banana leaf: clean silver-ochre scales, bright clear look, culinary market style. True transparent PNG background, centered 1:1.` |
| 3.4 | `ingredients/canned-tuna.png` | `256×256` | `A short round minimalist tin of canned tuna in water (cá ngừ đóng hộp) with lid curled open slightly showing clean flaky pale-pink tuna chunks inside; warm muted olive-and-cream unbranded tin exterior (NO text, NO brand logo). True transparent PNG background, centered 1:1.` |
| 3.5 | `ingredients/shrimp.png` | `256×256` | `Three plump cooked/fresh peeled shrimp with tails on, arranged in a neat curved cluster, warm coral-orange and ivory watercolor tones with a tiny parsley leaf. True transparent PNG background, centered 1:1.` |
| 3.6 | `ingredients/rice-grain.png` | `256×256` | `Uncooked white jasmine rice grains (gạo tẻ) heaped in a rustic warm wooden/terracotta measuring bowl with a few grains beside it and one small golden rice paddy stalk. Clearly uncooked dry grains (distinct from cooked rice bowl). True transparent PNG background, centered 1:1.` |
| 3.7 | `ingredients/fresh-noodles.png` | `256×256` | `Bundles of fresh white Vietnamese rice vermicelli / phở noodles (bún tươi & bánh phở tươi) coiled neatly on a small round woven bamboo tray lined with a green banana leaf corner. True transparent PNG background, centered 1:1.` |
| 3.8 | `ingredients/sweet-potato.png` | `256×256` | `Vietnamese honey sweet potato (khoai lang mật): one whole warm reddish-purple-skin sweet potato beside a halved piece revealing rich golden-amber flesh. Warm editorial watercolor, true transparent PNG background, centered 1:1.` |
| 3.9 | `ingredients/oats.png` | `256×256` | `Dry rolled oats (yến mạch cán dẹt) in a clean warm cream ceramic bowl with a small wooden scoop resting in the flakes, warm oat-beige and sand tones. True transparent PNG background, centered 1:1.` |
| 3.10 | `ingredients/bread.png` | `256×256` | `Plain Vietnamese bread & whole-wheat slice: one small crisp golden plain bánh mì roll (no meat filling) resting beside one slice of warm nutty whole-wheat toast. True transparent PNG background, centered 1:1.` |
| 3.11 | `fallbacks/carb-group.png` | `256×256` | `Minimalist carbohydrate/grain food group icon: a small warm sand ceramic cup of grains paired with two graceful golden ripe rice stalks tied together. True transparent PNG background, centered 1:1.` |

---

### Batch 4A — Mở Khóa Phase 5 (Confirmation): Sữa, Đồ Tập Gym, Trái Cây & Rau Xanh (9 file)
- **Mục tiêu:** Phủ kín nhóm bữa phụ tăng cơ (sữa tươi, sữa chua, whey protein, bơ đậu phộng), trái cây và nhóm rau lá (có tách Sống/Luộc chín).
- **Ảnh mẫu đính kèm vào ChatGPT để khóa style:** `05-chuoi.png`, `04-com-trang.png`, `08-canh-la-trang-tri.png`.

| STT | Đường dẫn lưu file gốc (`docs/design/v2/raw_p1/...`) | Cỡ đích (2D) | Prompt chi tiết dùng kèm Master Style-Anchor Header |
|---:|---|---|---|
| 4A.1 | `ingredients/guava.png` | `256×256` | `Fresh Vietnamese green guava (quả ổi): one crisp light-green round guava with a green leaf on the stem beside a clean wedge showing white flesh and tiny seeds. True transparent PNG background, centered 1:1.` |
| 4A.2 | `ingredients/apple.png` | `256×256` | `One crisp natural red-blush apple with warm golden-cream highlights and a single fresh green leaf on the stem. Hand-painted warm watercolor, true transparent PNG background, centered 1:1.` |
| 4A.3 | `ingredients/milk-carton.png` | `256×256` | `Minimalist unbranded warm-cream gable-top fresh milk carton standing beside a short clear glass of creamy white milk (NO text, NO letters, NO brand logo; only a subtle sage-green stripe motif). True transparent PNG background, centered 1:1.` |
| 4A.4 | `ingredients/yogurt.png` | `256×256` | `Smooth thick white yogurt in a small handcrafted cream ceramic cup with a small wooden/porcelain spoon resting inside, clean fresh look (NO text). True transparent PNG background, centered 1:1.` |
| 4A.5 | `ingredients/whey-protein.png` | `256×256` | `Minimalist unbranded matte warm-ivory protein powder tub with a forest-green lid beside a small scoop of fine vanilla-cream protein powder (NO text, NO brand logos). Clean premium lifestyle watercolor, true transparent PNG background, centered 1:1.` |
| 4A.6 | `ingredients/peanut-butter.png` | `256×256` | `A short clear glass jar of creamy golden-brown peanut butter with a warm wooden lid and three roasted peanuts resting beside the base (NO label text). True transparent PNG background, centered 1:1.` |
| 4A.7 | `ingredients/leafy-greens.png` | `256×256` | `A neat fresh market bundle of raw Vietnamese water spinach / bok choy greens (rau muống / cải xanh sống) tied with a natural bamboo strip: crisp vibrant sage-and-emerald leaves and tender stems. True transparent PNG background, centered 1:1.` |
| 4A.8 | `ingredients/leafy-greens-boiled.png` | `256×256` | `Boiled Vietnamese water spinach / greens (rau muống luộc chín) arranged neatly on a warm cream ceramic plate: tender glossy deep-green cooked stems and leaves. Clearly cooked plated dish, distinct from raw bundle. True transparent PNG background, centered 1:1.` |
| 4A.9 | `ingredients/broccoli.png` | `256×256` | `One compact fresh broccoli crown with a smaller floret beside it: rich natural forest-green florets and pale sage stem in warm watercolor. True transparent PNG background, centered 1:1.` |

---

### Batch 4B — Mở Khóa Phase 5 (Gia Vị/Rau Củ) & Phase 6 (`PotsScreen` — Nồi Của Tôi) (10 file)
- **Mục tiêu:** Hoàn tất 5 nguyên liệu rau quả/gia vị nấu ăn (`oil_suggestion`) và toàn bộ 5 hình món Nồi cơm nhà hiển thị ở `58dp` trên màn hình `Nồi của tôi`.
- **Ảnh mẫu đính kèm vào ChatGPT để khóa style:** `06-thit-kho-trung.png`, `01-pho-bo.png`.

| STT | Đường dẫn lưu file gốc (`docs/design/v2/raw_p1/...`) | Cỡ đích (2D) | Prompt chi tiết dùng kèm Master Style-Anchor Header |
|---:|---|---|---|
| 4B.1 | `ingredients/tomato.png` | `256×256` | `Two ripe red-orange Vietnamese plum/vine tomatoes (one whole with fresh green calyx, one halved showing juicy interior). Warm watercolor, true transparent PNG background, centered 1:1.` |
| 4B.2 | `ingredients/cucumber.png` | `256×256` | `One fresh green Vietnamese cucumber with three crisp diagonal pale-green slices resting in front of it. Warm watercolor, true transparent PNG background, centered 1:1.` |
| 4B.3 | `ingredients/cooking-oil.png` | `256×256` | `A small clear glass cruet/bottle of golden-amber vegetable cooking oil with a cork stopper beside a tiny porcelain dish holding a spoonful of golden oil. True transparent PNG background, centered 1:1.` |
| 4B.4 | `ingredients/fish-sauce.png` | `256×256` | `A small traditional Vietnamese cream ceramic dipping saucer filled with rich translucent amber-caramel fish sauce (nước mắm) garnished with two tiny red bird's-eye chili slices. True transparent PNG background, centered 1:1.` |
| 4B.5 | `ingredients/seasoning.png` | `256×256` | `A small handcrafted terracotta/cream spice jar with a tiny wooden spoon holding fine crystalline white/golden culinary seasoning granules (đường / hạt nêm), no text. True transparent PNG background, centered 1:1.` |
| 4B.6 | `pots/ca-kho-to.png` | `256×256` | `Vietnamese Cá kho tộ (caramelized fish in claypot) matching the exact claypot angle and style of 06-thit-kho-trung.png: dark terracotta two-handle claypot simmering thick glossy amber-brown fish steaks, sliced red chili, black pepper, and chopped green scallions. True transparent PNG background, centered 1:1.` |
| 4B.7 | `pots/canh-rau.png` | `256×256` | `Vietnamese home-cooked vegetable & minced pork soup (Canh rau ngót thịt bằm) in a wide warm cream ceramic soup bowl: clear savory broth, lush dark-green cooked leaves, tender minced pork bits. True transparent PNG background, centered 1:1.` |
| 4B.8 | `pots/canh-chua.png` | `256×256` | `Vietnamese sweet-and-sour fish soup (Canh chua cá) in a wide warm cream ceramic bowl: light tangy golden broth, white fish piece, red tomato wedges, green okra/taro stem slices (dọc mùng), bean sprouts, and fresh herbs on top. True transparent PNG background, centered 1:1.` |
| 4B.9 | `pots/mon-xao.png` | `256×256` | `Home-cooked Vietnamese stir-fry dish (Món xào cơm nhà) in a deep warm cream ceramic dish: tender savory stir-fried beef/chicken slices tossed with crisp green broccoli, bok choy, and carrot slices in a light glossy savory glaze. True transparent PNG background, centered 1:1.` |
| 4B.10 | `fallbacks/pot-clay.png` | `256×256` | `Traditional Vietnamese terracotta clay cooking pot (nồi đất) with its lid closed resting on a small woven rattan trivet, warm earthy brown glaze and subtle steam wisp. Used as generic home-cooked pot fallback. True transparent PNG background, centered 1:1.` |

---

> **Trạng thái hiện tại (Cập nhật đóng Phase 2C — 01/12/2026):**
> - **Phase 2B (8 ảnh mẫu P0):** **CLOSED — Owner Accepted** (đủ 8/8 file tại `docs/design/v2/samples/`, đã tích hợp runtime ở Phase 2D.1).
> - **Phase 2C (50 ảnh màu nước P1):** **CLOSED — Owner Accepted**. Kiểm kê thực tế xác nhận đủ **50/50** ảnh nguồn tại `docs/design/v2/raw_p1/` (`Batch 1: 10`, `Batch 2: 10`, `Batch 3: 11`, `Batch 4A: 9`, `Batch 4B: 10`; **0** file thiếu/thừa/trùng nội dung; bao gồm các bản lựa chọn lại của Batch 3 và các ảnh tách từ bảng tổng hợp của Batch 3 & 4B đã được Chủ dự án nghiệm thu).
> - **Phân tách trạng thái Nguồn vs. Runtime:**
>   - **Ảnh nguồn đã nghiệm thu:** **58 / 58 file** (`8` P0 `samples/` + `50` P1 `raw_p1/`), SHA-256 nguyên vẹn 100%.
>   - **Tài nguyên runtime hiện tại (`apps/mobile/assets/illustrations/`):** **82 / 82 PNG** (`4.353,9 KB` / `4,25 MB`, 100% PNG 32-bit Lossless theo **D08 & D10**): gồm **42 PNG** baseline lịch sử Phase 2D.1 (giữ nguyên 100% SHA-256) + **40 PNG** Batch 2–4B tích hợp ở Phase 2D.2.
>   - **Phase 2D.2 (Tích hợp 40 ảnh Batch 2–4B):** **CLOSED — Owner Accepted (02/12/2026)** (xem [PHASE_2D2_WALKTHROUGH.md](PHASE_2D2_WALKTHROUGH.md)).
>   - **24 tài nguyên P2 / M6:** Vẫn giữ trạng thái **Hoãn** theo phạm vi đã thống nhất (`0` file đưa vào runtime; tổng phạm vi dự kiến P0/P1/P2 là `106` file).
> - **Hồ sơ tích hợp:** [PHASE_2D1_WALKTHROUGH.md](PHASE_2D1_WALKTHROUGH.md) · [PHASE_2D2_WALKTHROUGH.md](PHASE_2D2_WALKTHROUGH.md).

---

## 5. Điểm Dừng Kiểm Soát Cuối Phase 2B (Ghi Nhận Lịch Sử Gate Check 2B)

*(Lưu ý: Mục 5 bên dưới là **ảnh chụp lịch sử tại thời điểm đóng Phase 2B** trước khi thực hiện Phase 2C và Phase 2D. Trạng thái hiện hành mới nhất được ghi nhận ở đầu tài liệu, mục 4 phía trên và [PHASE_2D2_WALKTHROUGH.md](PHASE_2D2_WALKTHROUGH.md).)*

- [x] Khóa phong cách **Warm Editorial Watercolor — Vietnamese Organic × Premium Lifestyle** theo 8 hình mẫu tại `docs/design/v2/samples/`.
- [x] Bảo toàn nguyên vẹn 100% file gốc trong `docs/design/v2/samples/`; xuất bản thử nghiệm tách biệt tại `docs/design/v2/samples_processed/` (`10,94 MB` → `603,8 KB`, giảm `94,6%` lossless, 0% kéo giãn).
- [x] Kiểm đếm tự động [ASSET_MANIFEST.md](ASSET_MANIFEST.md) tại thời điểm 2B (ban đầu `105` file với `23` vector; sau khi Phase 2D.1 giữ thêm biến thể Wordmark A thì tổng dự kiến P0/P1/P2 là `106` file = `82` P0/P1 runtime + `24` P2 hoãn).
- [x] Lưu trữ nguyên văn bản quyền & giấy phép MIT gốc của `vnlogos` tại [VNLOGOS_MIT_LICENSE.md](VNLOGOS_MIT_LICENSE.md); cấm tuyệt đối `vnlogos Pro`.
- [x] Xuất và kiểm chứng 2 bảng preview thực tế (`32–58dp`, `Phở bò` LẠNG vs `vnlogos`, 6 ngữ cảnh UI).
- [x] Lập xong kế hoạch sản xuất **50 tài nguyên P1** theo 5 Batch ưu tiên cho Phase 2C.
- [x] *(Ghi nhận lịch sử tại cuối Phase 2B)* Tại thời điểm đóng Phase 2B: chưa chạy Phase 2C hàng loạt, chưa tích hợp vào code app (Phase 2D), chưa sửa các màn hình Phase 3–9.
