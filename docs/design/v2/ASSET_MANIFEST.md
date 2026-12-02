# LẠNG Illustration System V1 — Asset Manifest & Food Mapping (Hiệu Chỉnh Phase 2B)

> **Tên hệ thống:** LẠNG Illustration System V1  
> **Phong cách mỹ thuật đã khóa (Style Lock):** **Warm Editorial Watercolor — Vietnamese Organic × Premium Lifestyle** (lấy trực tiếp 8 hình mẫu đã duyệt tại `docs/design/v2/samples/` làm chuẩn tham chiếu).  
> **Trạng thái sản xuất nguồn:** **Phase 2B & Phase 2C — CLOSED — Owner Accepted** (kiểm kê thực tế đủ **58/58** ảnh nguồn: `8` P0 tại `samples/` + `50` P1 tại `raw_p1/`).  
> **Trạng thái tích hợp runtime:** **82 PNG runtime đã tích hợp & nghiệm thu** tại `apps/mobile/assets/illustrations/` (`42` PNG baseline lịch sử Phase 2D.1 + `40` PNG Phase 2D.2, tổng `4.353,9 KB` / `4,25 MB`, 100% PNG 32-bit Lossless theo **D08 & D10**). **Phase 2D.2: CLOSED — Owner Accepted (02/12/2026)** (xem [PHASE_2D2_WALKTHROUGH.md](PHASE_2D2_WALKTHROUGH.md)); **24 tài nguyên P2/M6 vẫn hoãn**.  
> **Nguyên tắc bất biến về UX:** Hình minh họa chỉ mang tính nhận diện trực quan nhanh; **KHÔNG BAO GIỜ dùng hình đại diện để thay thế thông tin trạng thái `[Sống ⇄ / Chín ⇄]`**, khối lượng gram hay nguồn dữ liệu trên giao diện.  
> **Tài liệu pháp lý đi kèm:** [VNLOGOS_MIT_LICENSE.md](VNLOGOS_MIT_LICENSE.md) (lưu nguyên văn bản quyền & giấy phép MIT gốc của `vnlogos`).

---

## 1. Phân Biệt Nguồn Tài Nguyên & Bản Quyền (3 Nguồn Tách Bạch)

| Phân loại nguồn | Phạm vi sử dụng trong LẠNG | Giấy phép & Quy tắc pháp lý | Commit / Hồ sơ lưu trữ |
|---|---|---|---|
| **1. `LẠNG Own` (Tài nguyên tạo riêng cho LẠNG)** | Toàn bộ món ăn Việt phổ biến, nguyên liệu hằng ngày (tách riêng Sống/Chín cho nhóm tần suất cao), món Nồi cơm nhà, phong cảnh Việt Nam, cành lá, logo **LẠNG**, avatar mặc định, fallback illustrations và bộ UI icons giao diện | Thuộc quyền sử dụng trực tiếp của dự án LẠNG (tạo qua ChatGPT Image Generation bởi Chủ dự án + vector UI nội bộ) | Mẫu chuẩn khóa tại `docs/design/v2/samples/` |
| **2. `vnlogos (MIT)`** | Chọn lọc **8 món đặc sản vùng miền mở rộng (P2)** (`logos/dishes/*.svg`) và **6 line icon văn hóa (P2)** (`logos/lines/*.svg`) | **MIT License** (`Copyright (c) 2026 Nguyễn Văn Rin`). Bắt buộc lưu giữ nguyên văn thông báo bản quyền tại [VNLOGOS_MIT_LICENSE.md](VNLOGOS_MIT_LICENSE.md) và `ATTRIBUTION.md` khi tích hợp ở Phase 2D | Ghim commit `0c093f7b2058ba75442d728a8084d17a8235b382` |
| **3. `vnlogos (Trademark)`** | **7 logo chuỗi siêu thị (P2 cho M6):** Bách Hóa Xanh, WinMart, Co.opmart, AEON, Lotte Mart, GO!, MM Mega Market (`logos/brands/*.png`) | **Trademark của chủ sở hữu — KHÔNG thuộc MIT.** Chỉ dùng để nhận diện nguồn hóa đơn/Tủ đồ (nominative use), không bóp méo, không ngụ ý tài trợ | Ghim commit `0c093f7b2058ba75442d728a8084d17a8235b382` |
| **VÙNG CẤM (`vnlogos Pro`)** | Thư mục `site/pro/**` (*vnlogos Pro · Di sản*) | `All Rights Reserved`, có watermark, trả phí | **CẤM TUYỆT ĐỐI (`0` file sử dụng)** |

---

## 2. Kiểm Kê & Bảng Mapping Toàn Bộ 80 Thực Phẩm Trong `tools/data/foods_v1.csv`

### 2.1 Thống kê kiểm đếm tự động (Khớp 100% với bảng 80 dòng bên dưới)
- **Tổng số dòng trong `foods_v1.csv`:** **80 dòng**.
- **Nâng cấp tách Sống / Chín theo yêu cầu Phase 2B:** Bổ sung **5 asset trạng thái Chín (`cooked`) riêng biệt** cho các thực phẩm người tập gym ăn hằng ngày có ngoại quan Sống và Chín khác biệt rõ rệt:
  1. `ing_chicken_breast_cooked` (Ức gà luộc/áp chảo thái lát trắng mềm — tách khỏi `ing_chicken_breast` sống hồng).
  2. `ing_pork_cooked` (Thịt ba chỉ/thịt heo chín thái lát — tách khỏi thịt sống).
  3. `ing_beef_cooked` (Thịt bò chín/xào thái lát nâu mềm — tách khỏi thịt bò sống đỏ).
  4. `ing_egg_fried` (Trứng gà ốp la — tách khỏi `ing_eggs` nguyên quả & luộc lòng đào).
  5. `ing_leafy_greens_boiled` (Đĩa rau muống/cải luộc chín — tách khỏi bó rau tươi sống).
- **Kết quả kiểm đếm thực tế sau hiệu chỉnh trung thực D11 trên 80 dòng (đã kiểm chứng tự động qua `illustrationSystem.test.mjs` cho cả `source_ref` lẫn `name + state`):**
  - **`Exact`:** **40 / 80 dòng (`50,00%`)**
  - **`Representative`:** **33 / 80 dòng (`41,25%`)** *(gồm `#8 Cánh gà nướng` chuyển sang `ing_chicken_breast_cooked` thay vì đùi gà sống — D11.1).*
  - **`Intentional Safe Fallback` (`fallback_protein_group`):** **7 / 80 dòng (`8,75%`)** — gồm `#38 Tôm thẻ tươi (raw)` (D11.2: không dùng ảnh tôm chín đỏ cam) và 6 dòng cá chín / đậu phụ chiên (`#27 Cá basa chín`, `#29 Cá hồi áp chảo`, `#33 Cá nục chín`, `#35 Cá diêu hồng chín`, `#37 Cá chim chín`, `#41 Đậu phụ chiên` — D11.3: không dùng ảnh sống cho thực phẩm chín). *(6 hình `fallback_*` theo quy ước D12 cũng phục vụ món riêng user tự tạo, nhãn dinh dưỡng M5 `source='label'` và `ai_estimate` ngoài DB).*

### 2.2 Bảng Mapping Chi Tiết 80 Thực Phẩm (`foods_v1.csv`)

| # | Canonical Food Name (`name_vi` · `state`) | `source_ref` | Nhóm thực phẩm | Asset Key đề xuất | `vnlogos` tương ứng | Cần tạo mới | Fallback phù hợp | Mức độ khớp |
|---:|---|---|---|---|---|---|---|---|
| 1 | Ức gà phi lê (`raw`) | `FDC-171077` | Thịt & Gia cầm | `ing_chicken_breast` | — | Đã có (Mẫu #2) | `fallback_protein_group` | **Exact** |
| 2 | Ức gà luộc (`cooked`) | `FDC-171477` | Thịt & Gia cầm | `ing_chicken_breast_cooked` | — | Có (Tách Sống/Chín) | `fallback_protein_group` | **Exact** |
| 3 | Đùi gà có xương (`raw`) | `VN-P01` | Thịt & Gia cầm | `ing_chicken_drumstick` | — | Có | `fallback_protein_group` | **Exact** |
| 4 | Đùi gà luộc (`cooked`) | `FDC-172388` | Thịt & Gia cầm | `ing_chicken_breast_cooked` | — | Dùng chung #2 | `fallback_protein_group` | **Representative** |
| 5 | Má đùi gà lọc xương (`raw`) | `FDC-172385` | Thịt & Gia cầm | `ing_chicken_drumstick` | — | Dùng chung #3 | `fallback_protein_group` | **Representative** |
| 6 | Má đùi gà chín (`cooked`) | `FDC-172389` | Thịt & Gia cầm | `ing_chicken_breast_cooked` | — | Dùng chung #2 | `fallback_protein_group` | **Representative** |
| 7 | Cánh gà có xương (`raw`) | `VN-P02` | Thịt & Gia cầm | `ing_chicken_drumstick` | — | Dùng chung #3 | `fallback_protein_group` | **Representative** |
| 8 | Cánh gà nướng (`cooked`) | `FDC-172393` | Thịt & Gia cầm | `ing_chicken_breast_cooked` | — | Dùng chung #2 (D11.1) | `fallback_protein_group` | **Representative** |
| 9 | Thịt ba chỉ (`raw`) | `VN-M01` | Thịt & Gia cầm | `ing_pork_belly` | — | Có | `fallback_protein_group` | **Exact** |
| 10 | Thịt ba chỉ chín (`cooked`) | `VN-M01C` | Thịt & Gia cầm | `ing_pork_cooked` | — | Có (Tách Sống/Chín) | `fallback_protein_group` | **Exact** |
| 11 | Thịt nạc vai heo (`raw`) | `VN-M02` | Thịt & Gia cầm | `ing_pork_lean` | — | Dùng chung #13 | `fallback_protein_group` | **Representative** |
| 12 | Thịt nạc vai heo chín (`cooked`) | `FDC-168249` | Thịt & Gia cầm | `ing_pork_cooked` | — | Dùng chung #10 | `fallback_protein_group` | **Representative** |
| 13 | Thịt thăn heo (`raw`) | `VN-M03` | Thịt & Gia cầm | `ing_pork_lean` | — | Có | `fallback_protein_group` | **Exact** |
| 14 | Thịt thăn heo chín (`cooked`) | `FDC-168345` | Thịt & Gia cầm | `ing_pork_cooked` | — | Dùng chung #10 | `fallback_protein_group` | **Representative** |
| 15 | Thịt đùi heo (`raw`) | `VN-M04` | Thịt & Gia cầm | `ing_pork_lean` | — | Dùng chung #13 | `fallback_protein_group` | **Representative** |
| 16 | Thịt đùi heo chín (`cooked`) | `FDC-168255` | Thịt & Gia cầm | `ing_pork_cooked` | — | Dùng chung #10 | `fallback_protein_group` | **Representative** |
| 17 | Thịt heo xay (`raw`) | `VN-M05` | Thịt & Gia cầm | `ing_pork_lean` | — | Dùng chung #13 | `fallback_protein_group` | **Representative** |
| 18 | Thịt bò thăn (`raw`) | `VN-B01` | Thịt & Gia cầm | `ing_beef` | — | Có | `fallback_protein_group` | **Exact** |
| 19 | Thịt bò chín (`cooked`) | `FDC-174036` | Thịt & Gia cầm | `ing_beef_cooked` | — | Có (Tách Sống/Chín) | `fallback_protein_group` | **Exact** |
| 20 | Trứng gà (`raw`) | `VN-E01` | Trứng & Đậu | `ing_eggs` | — | Đã có (Mẫu #3) | `fallback_protein_group` | **Exact** |
| 21 | Trứng gà luộc (`cooked`) | `FDC-173424` | Trứng & Đậu | `ing_eggs` | — | Đã có (Mẫu #3) | `fallback_protein_group` | **Exact** |
| 22 | Trứng gà ốp la (`cooked`) | `FDC-173423` | Trứng & Đậu | `ing_egg_fried` | — | Có (Tách ốp la) | `fallback_protein_group` | **Exact** |
| 23 | Lòng trắng trứng gà (`raw`) | `FDC-172183` | Trứng & Đậu | `ing_eggs` | — | Dùng chung #20 | `fallback_protein_group` | **Representative** |
| 24 | Trứng vịt (`raw`) | `VN-E02` | Trứng & Đậu | `ing_eggs` | — | Dùng chung #20 | `fallback_protein_group` | **Representative** |
| 25 | Trứng vịt luộc (`cooked`) | `VN-E02C` | Trứng & Đậu | `ing_eggs` | — | Dùng chung #20 | `fallback_protein_group` | **Representative** |
| 26 | Cá basa phi lê (`raw`) | `VN-F01` | Cá & Hải sản | `ing_fish_white_fillet` | — | Có | `fallback_protein_group` | **Exact** |
| 27 | Cá basa chín (`cooked`) | `VN-F01C` | Cá & Hải sản | `fallback_protein_group` | — | Fallback có chủ đích (D11.3) | `fallback_protein_group` | **Fallback** |
| 28 | Cá hồi phi lê (`raw`) | `FDC-175167` | Cá & Hải sản | `ing_salmon` | — | Có | `fallback_protein_group` | **Exact** |
| 29 | Cá hồi áp chảo (`cooked`) | `FDC-175168` | Cá & Hải sản | `fallback_protein_group` | — | Fallback có chủ đích (D11.3) | `fallback_protein_group` | **Fallback** |
| 30 | Cá ngừ tươi (`raw`) | `FDC-175159` | Cá & Hải sản | `ing_fish_white_fillet` | — | Dùng chung #26 | `fallback_protein_group` | **Representative** |
| 31 | Cá ngừ đóng hộp ngâm nước (`na`) | `FDC-175158` | Cá & Hải sản | `ing_canned_tuna` | — | Có | `fallback_packaged_item` | **Exact** |
| 32 | Cá nục tươi (`raw`) | `VN-F02` | Cá & Hải sản | `ing_fish_whole` | — | Có | `fallback_protein_group` | **Exact** |
| 33 | Cá nục chín (`cooked`) | `VN-F02C` | Cá & Hải sản | `fallback_protein_group` | — | Fallback có chủ đích (D11.3) | `fallback_protein_group` | **Fallback** |
| 34 | Cá diêu hồng tươi (`raw`) | `VN-F03` | Cá & Hải sản | `ing_fish_whole` | — | Dùng chung #32 | `fallback_protein_group` | **Representative** |
| 35 | Cá diêu hồng chín (`cooked`) | `FDC-175177` | Cá & Hải sản | `fallback_protein_group` | — | Fallback có chủ đích (D11.3) | `fallback_protein_group` | **Fallback** |
| 36 | Cá chim tươi (`raw`) | `VN-F04` | Cá & Hải sản | `ing_fish_whole` | — | Dùng chung #32 | `fallback_protein_group` | **Representative** |
| 37 | Cá chim chín (`cooked`) | `VN-F04C` | Cá & Hải sản | `fallback_protein_group` | — | Fallback có chủ đích (D11.3) | `fallback_protein_group` | **Fallback** |
| 38 | Tôm thẻ tươi (`raw`) | `VN-F05` | Cá & Hải sản | `fallback_protein_group` | — | Fallback có chủ đích (D11.2) | `fallback_protein_group` | **Fallback** |
| 39 | Tôm luộc (`cooked`) | `FDC-175180` | Cá & Hải sản | `ing_shrimp` | — | Có (D11.2) | `fallback_protein_group` | **Exact** |
| 40 | Đậu phụ trắng (`raw`) | `VN-D01` | Trứng & Đậu | `ing_tofu` | — | Có | `fallback_protein_group` | **Exact** |
| 41 | Đậu phụ chiên (`cooked`) | `VN-D01C` | Trứng & Đậu | `fallback_protein_group` | — | Fallback có chủ đích (D11.3) | `fallback_protein_group` | **Fallback** |
| 42 | Cơm trắng (`cooked`) | `VN-C01C` | Tinh bột | `ing_white_rice` | — | Đã có (Mẫu #4) | `fallback_carb_group` | **Exact** |
| 43 | Gạo tẻ (`raw`) | `VN-C01` | Tinh bột | `ing_rice_grain` | — | Có | `fallback_carb_group` | **Exact** |
| 44 | Bún tươi (`cooked`) | `VN-C02` | Tinh bột | `ing_fresh_noodles` | — | Có | `fallback_carb_group` | **Exact** |
| 45 | Bánh phở tươi (`cooked`) | `VN-C03` | Tinh bột | `ing_fresh_noodles` | — | Dùng chung #44 | `fallback_carb_group` | **Representative** |
| 46 | Khoai lang sống (`raw`) | `VN-C04` | Tinh bột | `ing_sweet_potato` | — | Có | `fallback_carb_group` | **Exact** |
| 47 | Khoai lang luộc (`cooked`) | `VN-C04C` | Tinh bột | `ing_sweet_potato` | — | Dùng chung #46 | `fallback_carb_group` | **Representative** |
| 48 | Yến mạch cán dẹt (`raw`) | `FDC-173904` | Tinh bột | `ing_oats` | — | Có | `fallback_packaged_item` | **Exact** |
| 49 | Bánh mì trắng Việt Nam (`cooked`) | `VN-C05` | Tinh bột | `ing_bread` | — | Có | `fallback_carb_group` | **Exact** |
| 50 | Bánh mì nguyên cám (`na`) | `FDC-172688` | Tinh bột | `ing_bread` | — | Dùng chung #49 | `fallback_packaged_item` | **Representative** |
| 51 | Chuối tiêu (`raw`) | `VN-FR01` | Trái cây | `ing_banana` | — | Đã có (Mẫu #5) | `fallback_veg_basket` | **Exact** |
| 52 | Ổi (`raw`) | `VN-FR02` | Trái cây | `ing_guava` | — | Có | `fallback_veg_basket` | **Exact** |
| 53 | Táo (`raw`) | `FDC-171688` | Trái cây | `ing_apple` | — | Có | `fallback_veg_basket` | **Exact** |
| 54 | Sữa tươi không đường (`na`) | `VN-DR01` | Sữa & Đóng gói | `ing_milk_carton` | — | Có | `fallback_packaged_item` | **Exact** |
| 55 | Sữa tươi có đường (`na`) | `VN-DR02` | Sữa & Đóng gói | `ing_milk_carton` | — | Dùng chung #54 | `fallback_packaged_item` | **Exact** |
| 56 | Sữa chua có đường (`na`) | `VN-DR03` | Sữa & Đóng gói | `ing_yogurt` | — | Dùng chung #57 | `fallback_packaged_item` | **Exact** |
| 57 | Sữa chua không đường (`na`) | `VN-DR04` | Sữa & Đóng gói | `ing_yogurt` | — | Có | `fallback_packaged_item` | **Exact** |
| 58 | Sữa chua Hy Lạp (`na`) | `FDC-171304` | Sữa & Đóng gói | `ing_yogurt` | — | Dùng chung #57 | `fallback_packaged_item` | **Representative** |
| 59 | Sữa bắp (`na`) | `VN-DR05` | Sữa & Đóng gói | `ing_milk_carton` | — | Dùng chung #54 | `fallback_packaged_item` | **Representative** |
| 60 | Sữa đậu nành có đường (`na`) | `VN-DR06` | Sữa & Đóng gói | `ing_milk_carton` | — | Dùng chung #54 | `fallback_packaged_item` | **Representative** |
| 61 | Sữa đậu nành không đường (`na`) | `FDC-175215` | Sữa & Đóng gói | `ing_milk_carton` | — | Dùng chung #54 | `fallback_packaged_item` | **Representative** |
| 62 | Whey protein (`na`) | `FDC-173177` | Sữa & Đóng gói | `ing_whey_protein` | — | Có | `fallback_packaged_item` | **Exact** |
| 63 | Bơ đậu phộng (`na`) | `FDC-172470` | Sữa & Đóng gói | `ing_peanut_butter` | — | Có | `fallback_packaged_item` | **Exact** |
| 64 | Rau muống sống (`raw`) | `VN-V01` | Rau củ | `ing_leafy_greens` | — | Có | `fallback_veg_basket` | **Exact** |
| 65 | Rau muống luộc (`cooked`) | `VN-V01C` | Rau củ | `ing_leafy_greens_boiled` | — | Có (Tách Sống/Chín) | `fallback_veg_basket` | **Exact** |
| 66 | Cải thìa sống (`raw`) | `VN-V02` | Rau củ | `ing_leafy_greens` | — | Dùng chung #64 | `fallback_veg_basket` | **Representative** |
| 67 | Cải thìa luộc (`cooked`) | `VN-V02C` | Rau củ | `ing_leafy_greens_boiled` | — | Dùng chung #65 | `fallback_veg_basket` | **Representative** |
| 68 | Bông cải xanh sống (`raw`) | `FDC-170379` | Rau củ | `ing_broccoli` | — | Có | `fallback_veg_basket` | **Exact** |
| 69 | Bông cải xanh luộc (`cooked`) | `FDC-169967` | Rau củ | `ing_broccoli` | — | Dùng chung #68 | `fallback_veg_basket` | **Representative** |
| 70 | Cải ngọt sống (`raw`) | `VN-V03` | Rau củ | `ing_leafy_greens` | — | Dùng chung #64 | `fallback_veg_basket` | **Representative** |
| 71 | Cải ngọt luộc (`cooked`) | `VN-V03C` | Rau củ | `ing_leafy_greens_boiled` | — | Dùng chung #65 | `fallback_veg_basket` | **Representative** |
| 72 | Cà chua (`raw`) | `VN-V04` | Rau củ | `ing_tomato` | — | Có | `fallback_veg_basket` | **Exact** |
| 73 | Dưa chuột (`raw`) | `VN-V05` | Rau củ | `ing_cucumber` | — | Có | `fallback_veg_basket` | **Exact** |
| 74 | Dầu ăn thực vật (`na`) | `VN-O01` | Dầu & Gia vị | `ing_cooking_oil` | — | Có | `fallback_packaged_item` | **Exact** |
| 75 | Nước mắm (`na`) | `VN-S01` | Dầu & Gia vị | `ing_fish_sauce` | — | Có | `fallback_packaged_item` | **Exact** |
| 76 | Nước tương (`na`) | `FDC-174277` | Dầu & Gia vị | `ing_fish_sauce` | — | Dùng chung #75 | `fallback_packaged_item` | **Representative** |
| 77 | Đường trắng (`na`) | `VN-S02` | Dầu & Gia vị | `ing_seasoning` | — | Có | `fallback_packaged_item` | **Exact** |
| 78 | Mì chính (`na`) | `VN-S03` | Dầu & Gia vị | `ing_seasoning` | — | Dùng chung #77 | `fallback_packaged_item` | **Representative** |
| 79 | Hạt nêm (`na`) | `VN-S04` | Dầu & Gia vị | `ing_seasoning` | — | Dùng chung #77 | `fallback_packaged_item` | **Representative** |
| 80 | Dầu hào (`na`) | `FDC-173578` | Dầu & Gia vị | `ing_fish_sauce` | — | Dùng chung #75 | `fallback_packaged_item` | **Representative** |

---

## 3. Tổng Hợp Số Lượng File Theo Từng Nhóm (Nguồn Đã Nghiệm Thu vs. Runtime Đã Tích Hợp)

*(Phân tách rõ: **Ảnh nguồn đã nghiệm thu** `58` file tại `samples/` + `raw_p1/`; **Runtime đã tích hợp (Phase 2D.1 + 2D.2)** **`82` PNG** gồm `18` màu nước 2D.1 + `40` màu nước 2D.2 + `24` vector nội bộ; **Hoãn P2/M6** `24` file → tổng phạm vi dự kiến P0/P1/P2 là `106` file.)*

| # | Nhóm tài nguyên | Tổng file PNG dự kiến (Full V1+M6) | Trong đó P0+P1 (Runtime V1) | Trong đó P2 (Hoãn tới M6 / Mở rộng) | Nguồn màu nước đã nghiệm thu (`samples/` + `raw_p1/`) | Runtime màu nước đã tích hợp (Phase 2D.1) | Runtime màu nước đã tích hợp (Phase 2D.2) | Runtime Vector đã tích hợp (Phase 2D.1) |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | **Vietnamese dishes** (`dishes/`) | **14** | 6 | 8 (MIT, P2) | **6** (`1` P0 + `5` Batch 1) | **6** | **0** | 0 |
| 2 | **Ingredients** (`ingredients/`) | **37** | 37 | 0 | **37** (`4` P0 + `33` Batch 2–4B) | **4** | **33** | 0 |
| 3 | **Home-cooked dishes** (`pots/`) | **5** | 5 | 0 | **5** (`1` P0 + `4` Batch 4B) | **1** | **4** | 0 |
| 4 | **Editorial landscapes** (`editorial/`) | **3** | 2 | 1 | **2** (`1` P0 + `1` Batch 1) | **2** | **0** | 0 |
| 5 | **Botanical decorations** (`decorations/`) | **2** | 2 | 0 | **1** (`08-canh-la` P0) | **1** | **0** | **1** (`brand-leaf`) |
| 6 | **Brand identity** (`brand/`) | **3** *(gồm 2 biến thể Wordmark)* | 3 | 0 | **1** (`avatar-nature` Batch 1) | **1** | **0** | **2** (`lang-wordmark` A & B) |
| 7 | **UI & Cultural icons** (`icons/`) | **29** | 21 | 8 (`6` MIT + `2` P2) | **0** | **0** | **0** | **21** (Monoline P1) |
| 8 | **Fallback illustrations** (`fallbacks/`) | **6** | 6 | 0 | **6** (`3` Batch 1 + `3` Batch 2/3/4B) | **3** | **3** | 0 |
| 9 | **Merchant logos** (`merchants/`) | **7** *(+1 RN badge Maxidi)* | 0 | 7 (Trademark, P2) | **0** | **0** | **0** | 0 |
| — | **TỔNG CỘNG (FILE PNG)** | **106 file** | **82 file** | **24 file (Hoãn)** | **58 file (Đủ 100% — 2B+2C CLOSED)** | **18 file** | **40 file (Batch 2–4B)** | **24 file** |

*(Ghi chú số lượng: Tổng P0+P1 tăng từ `81` lên **`82` file PNG** do Phase 2D.1 giữ cả 2 biến thể Wordmark `lang-wordmark.png` và `lang-wordmark-plain.png` trong `assetRegistry.ts` → `42` PNG hiện có + `40` PNG Batch 2–4B = **`82` PNG runtime**.)*

---

## 4. Danh Mục Chi Tiết 9 Nhóm Tài Nguyên (Đếm Từng File Chính Xác)

### 4.1 Nhóm 1 — Vietnamese Dishes (`dishes/` · 14 file PNG)
| Asset ID | Tên tiếng Việt | Filename đề xuất | Mô tả hình ảnh | Kích thước gốc | Kích thước hiển thị | Nền | Vị trí sử dụng | Nguồn | Giấy phép | Ưu tiên | Trạng thái hiện tại |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `dish_pho_bo` | Phở bò | `dishes/pho-bo.png` | Tô phở bò gốm kem viền xanh rêu, nước trong, bò tái, hành ngò, ớt lát | `256×256` | `48` / `52` | Transparent | Home, Confirmation | `LẠNG Own` (`01-pho-bo.png`) | LẠNG Own | **P0** | **Đã có & Đã kiểm chứng 2B** |
| `dish_bun_bo_hue` | Bún bò Huế | `dishes/bun-bo-hue.png` | Tô bún bò Huế nước màu điều ấm, sợi bún to, bắp bò, chả | `256×256` | `48` / `52` | Transparent | Home, Confirmation | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 1) · Đã tích hợp runtime (Phase 2D.1) |
| `dish_com_tam` | Cơm tấm sườn bì chả | `dishes/com-tam.png` | Đĩa cơm tấm sườn nướng vàng nâu, bì, chả trứng, dưa góp | `256×256` | `48` / `52` | Transparent | Home, Confirmation | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 1) · Đã tích hợp runtime (Phase 2D.1) |
| `dish_com_ga` | Cơm gà | `dishes/com-ga.png` | Đĩa cơm gà nghệ vàng dịu, gà xé/chặt, rau răm | `256×256` | `48` / `52` | Transparent | Home, Confirmation | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 1) · Đã tích hợp runtime (Phase 2D.1) |
| `dish_banh_mi_thit` | Bánh mì thịt | `dishes/banh-mi-thit.png` | Ổ bánh mì Việt giòn kẹp thịt nướng, đồ chua, ngò rí | `256×256` | `48` / `52` | Transparent | Home, Confirmation | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 1) · Đã tích hợp runtime (Phase 2D.1) |
| `dish_tra_da` | Trà đá | `dishes/tra-da.png` | Ly thủy tinh trà đá vàng hổ phách kèm viên đá & lá trà xanh | `256×256` | `48` / `52` | Transparent | Home, Confirmation | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 1) · Đã tích hợp runtime (Phase 2D.1) |
| `dish_bun_cha` | Bún chả | `dishes/bun-cha.png` | Rasterize từ `vnlogos/logos/dishes/bun-cha.svg` | `256×256` | `48×48` | Transparent | Món đặc sản mở rộng | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |
| `dish_banh_cuon` | Bánh cuốn | `dishes/banh-cuon.png` | Rasterize từ `vnlogos/logos/dishes/banh-cuon.svg` | `256×256` | `48×48` | Transparent | Món đặc sản mở rộng | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |
| `dish_bun_dau` | Bún đậu mắm tôm | `dishes/bun-dau-mam-tom.png` | Rasterize từ `vnlogos/logos/dishes/bun-dau-mam-tom.svg` | `256×256` | `48×48` | Transparent | Món đặc sản mở rộng | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |
| `dish_mi_quang` | Mì Quảng | `dishes/mi-quang.png` | Rasterize từ `vnlogos/logos/dishes/mi-quang.svg` | `256×256` | `48×48` | Transparent | Món đặc sản mở rộng | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |
| `dish_goi_cuon` | Gỏi cuốn | `dishes/goi-cuon.png` | Rasterize từ `vnlogos/logos/dishes/goi-cuon.svg` | `256×256` | `48×48` | Transparent | Món đặc sản mở rộng | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |
| `dish_hu_tieu` | Hủ tiếu | `dishes/hu-tieu-nam-vang.png` | Rasterize từ `vnlogos/logos/dishes/hu-tieu-nam-vang.svg` | `256×256` | `48×48` | Transparent | Món đặc sản mở rộng | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |
| `dish_xoi_xeo` | Xôi | `dishes/xoi-xeo.png` | Rasterize từ `vnlogos/logos/dishes/xoi-xeo.svg` | `256×256` | `48×48` | Transparent | Món đặc sản mở rộng | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |
| `dish_ca_phe_sua` | Cà phê sữa đá | `dishes/ca-phe-sua-da.png` | Rasterize từ `vnlogos/logos/dishes/ca-phe-sua-da.svg` | `256×256` | `48×48` | Transparent | Món đặc sản mở rộng | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |

### 4.2 Nhóm 2 — Ingredients (`ingredients/` · 37 file PNG = 4 Đã có + 33 Tạo ở 2C)
| Asset ID | Tên tiếng Việt | Filename đề xuất | Mô tả hình ảnh | Kích thước gốc | Kích thước hiển thị | Nền | Vị trí sử dụng | Nguồn | Giấy phép | Ưu tiên | Trạng thái hiện tại |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `ing_chicken_breast` | Ức gà sống | `ingredients/chicken-breast.png` | Hai miếng ức gà phi lê sống hồng nhạt sạch kèm lá húng | `256×256` | `32`–`52` | Transparent | Confirmation (`raw`), Pantry | `LẠNG Own` (`02-uc-ga.png`) | LẠNG Own | **P0** | **Đã có & Đã kiểm chứng 2B** |
| `ing_chicken_breast_cooked` | Ức gà chín | `ingredients/chicken-breast-cooked.png` | Ức gà luộc/áp chảo trắng ngà thái lát mọng nước kèm lá ngò | `256×256` | `32`–`52` | Transparent | Home, QuickRepeat, Confirmation (`cooked`) | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 2) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_chicken_drumstick` | Đùi & cánh gà | `ingredients/chicken-drumstick.png` | Hai chiếc đùi tỏi gà tươi vàng hồng tự nhiên | `256×256` | `32`–`52` | Transparent | Confirmation, Pots, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 2) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_pork_belly` | Thịt ba chỉ sống | `ingredients/pork-belly.png` | Khối thịt ba chỉ sống vân nạc mỡ rõ nét | `256×256` | `32`–`52` | Transparent | Confirmation (`raw`), Pots, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 2) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_pork_cooked` | Thịt heo chín | `ingredients/pork-cooked.png` | Đĩa gốm nhỏ bày lát thịt ba chỉ/thịt heo luộc chín trắng ngà sạch | `256×256` | `32`–`52` | Transparent | Confirmation (`cooked`), QuickRepeat | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 2) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_pork_lean` | Thịt heo nạc sống | `ingredients/pork-lean.png` | Miếng thịt thăn heo hồng tươi kèm vài lát thái | `256×256` | `32`–`52` | Transparent | Confirmation (`raw`), Pots, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 2) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_beef` | Thịt bò sống | `ingredients/beef.png` | Miếng thăn bò sống đỏ tươi vân nhẹ | `256×256` | `32`–`52` | Transparent | Confirmation (`raw`), Pots, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 2) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_beef_cooked` | Thịt bò chín | `ingredients/beef-cooked.png` | Các lát thịt bò áp chảo/xào chín mềm màu nâu ấm kèm tiêu & hành | `256×256` | `32`–`52` | Transparent | Confirmation (`cooked`), QuickRepeat | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 2) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_eggs` | Trứng gà / luộc | `ingredients/eggs.png` | Hai quả trứng nâu & nửa quả trứng luộc lòng đào vàng cam | `256×256` | `32`–`52` | Transparent | Home, QuickRepeat, Confirmation, Pantry | `LẠNG Own` (`03-trung.png`) | LẠNG Own | **P0** | **Đã có & Đã kiểm chứng 2B** |
| `ing_egg_fried` | Trứng ốp la | `ingredients/egg-fried.png` | Trứng gà ốp la lòng đỏ cam óng rìa giòn nhẹ kèm chút tiêu & hành lá | `256×256` | `32`–`52` | Transparent | Home, QuickRepeat, Confirmation | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 2) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_tofu` | Đậu phụ | `ingredients/tofu.png` | Hai bìa đậu phụ trắng kem mịn đặt gọn kèm nhánh hành | `256×256` | `32`–`52` | Transparent | Confirmation, Pots, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 2) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_fish_white_fillet` | Phi lê cá trắng | `ingredients/fish-white-fillet.png` | Miếng phi lê cá basa trắng hồng kèm lát chanh | `256×256` | `32`–`52` | Transparent | Confirmation, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 3) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_salmon` | Cá hồi | `ingredients/salmon.png` | Khúc phi lê cá hồi cam tươi vân mỡ trắng | `256×256` | `32`–`52` | Transparent | Confirmation, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 3) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_fish_whole` | Cá nguyên con | `ingredients/fish-whole.png` | Cá tươi nguyên con sạch sẽ trên tàu lá chuối nhỏ | `256×256` | `32`–`52` | Transparent | Confirmation, Pots, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 3) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_canned_tuna` | Cá ngừ hộp | `ingredients/canned-tuna.png` | Hộp cá ngừ thấp mở nắp thấy thớ cá ngừ sạch | `256×256` | `32`–`52` | Transparent | Confirmation, QuickRepeat | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 3) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_shrimp` | Tôm | `ingredients/shrimp.png` | Ba con tôm tươi/hấp cong hồng cam tự nhiên | `256×256` | `32`–`52` | Transparent | Confirmation, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 3) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_white_rice` | Cơm trắng | `ingredients/white-rice.png` | Bát gốm nâu cát viền xanh rêu đầy cơm trắng tơi dẻo | `256×256` | `32`–`52` | Transparent | Home, QuickRepeat, Confirmation | `LẠNG Own` (`04-com-trang.png`) | LẠNG Own | **P0** | **Đã có & Đã kiểm chứng 2B** |
| `ing_rice_grain` | Gạo tẻ | `ingredients/rice-grain.png` | Bát gỗ/gốm mộc đựng hạt gạo trắng khô | `256×256` | `32`–`52` | Transparent | Confirmation, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 3) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_fresh_noodles` | Bún & phở tươi | `ingredients/fresh-noodles.png` | Cuộn bún/phở tươi trắng ngà đặt trên mẹt tre | `256×256` | `32`–`52` | Transparent | Confirmation, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 3) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_sweet_potato` | Khoai lang | `ingredients/sweet-potato.png` | Củ khoai lang vỏ tím đỏ và nửa củ ruột vàng mật | `256×256` | `32`–`52` | Transparent | Confirmation, QuickRepeat, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 3) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_oats` | Yến mạch | `ingredients/oats.png` | Bát gốm đựng yến mạch cán dẹt kèm muỗng gỗ | `256×256` | `32`–`52` | Transparent | Confirmation, QuickRepeat | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 3) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_bread` | Bánh mì không & lát | `ingredients/bread.png` | Ổ bánh mì Việt vàng giòn kèm 1 lát bánh mì nguyên cám | `256×256` | `32`–`52` | Transparent | Confirmation, QuickRepeat | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 3) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_banana` | Chuối | `ingredients/banana.png` | Cặp chuối chín vàng tươi cuống xanh nhẹ | `256×256` | `32`–`52` | Transparent | Home, QuickRepeat, Confirmation | `LẠNG Own` (`05-chuoi.png`) | LẠNG Own | **P0** | **Đã có & Đã kiểm chứng 2B** |
| `ing_guava` | Ổi | `ingredients/guava.png` | Quả ổi xanh giòn kèm nửa quả ruột trắng | `256×256` | `32`–`52` | Transparent | Confirmation, QuickRepeat | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4A) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_apple` | Táo | `ingredients/apple.png` | Quả táo đỏ hồng tự nhiên có lá xanh ở cuống | `256×256` | `32`–`52` | Transparent | Confirmation, QuickRepeat | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4A) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_milk_carton` | Sữa tươi & sữa hạt | `ingredients/milk-carton.png` | Hộp sữa giấy kem tối giản không nhãn hiệu cạnh ly sữa trắng | `256×256` | `32`–`52` | Transparent | Confirmation, QuickRepeat | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4A) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_yogurt` | Sữa chua | `ingredients/yogurt.png` | Hũ gốm sữa chua trắng sánh kèm muỗng nhỏ | `256×256` | `32`–`52` | Transparent | Confirmation, QuickRepeat | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4A) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_whey_protein` | Whey protein | `ingredients/whey-protein.png` | Hũ đạm tối giản màu kem/xanh rêu không logo cạnh muỗng bột | `256×256` | `32`–`52` | Transparent | Confirmation, QuickRepeat | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4A) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_peanut_butter` | Bơ đậu phộng | `ingredients/peanut-butter.png` | Hũ thủy tinh bơ đậu phộng nâu vàng kèm vài hạt lạc | `256×256` | `32`–`52` | Transparent | Confirmation, QuickRepeat | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4A) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_leafy_greens` | Rau lá sống | `ingredients/leafy-greens.png` | Bó rau muống/cải xanh non tươi mướt | `256×256` | `32`–`52` | Transparent | Confirmation (`raw`), Pots, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4A) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_leafy_greens_boiled` | Rau luộc chín | `ingredients/leafy-greens-boiled.png` | Đĩa gốm kem bày rau muống/cải luộc xanh bóng gọn gàng | `256×256` | `32`–`52` | Transparent | Home, Confirmation (`cooked`) | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4A) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_broccoli` | Bông cải xanh | `ingredients/broccoli.png` | Nhánh bông cải xanh tươi màu xanh trầm tự nhiên | `256×256` | `32`–`52` | Transparent | Confirmation, Pots, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4A) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_tomato` | Cà chua | `ingredients/tomato.png` | Hai quả cà chua đỏ mọng cuống xanh tươi | `256×256` | `32`–`52` | Transparent | Confirmation, Pots, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4B) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_cucumber` | Dưa chuột | `ingredients/cucumber.png` | Trái dưa leo xanh kèm lát cắt chéo mọng nước | `256×256` | `32`–`52` | Transparent | Confirmation, Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4B) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_cooking_oil` | Dầu ăn | `ingredients/cooking-oil.png` | Chai thủy tinh nhỏ dầu ăn vàng trong kèm chén nhỏ | `256×256` | `32`–`52` | Transparent | Confirmation (`oil_suggestion`), Pots | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4B) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_fish_sauce` | Nước mắm & sốt | `ingredients/fish-sauce.png` | Chén gốm nước mắm màu cánh gián kèm lát ớt đỏ | `256×256` | `32`–`52` | Transparent | Confirmation, Pots | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4B) · Đã tích hợp runtime (Phase 2D.2) |
| `ing_seasoning` | Đường & hạt nêm | `ingredients/seasoning.png` | Hũ gốm nhỏ & muỗng gỗ đựng gia vị hạt sáng sạch | `256×256` | `32`–`52` | Transparent | Confirmation, Pots | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4B) · Đã tích hợp runtime (Phase 2D.2) |

### 4.3 Nhóm 3 — Home-Cooked Dishes / Pots (`pots/` · 5 file PNG)
| Asset ID | Tên tiếng Việt | Filename đề xuất | Mô tả hình ảnh | Kích thước gốc | Kích thước hiển thị | Nền | Vị trí sử dụng | Nguồn | Giấy phép | Ưu tiên | Trạng thái hiện tại |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `pot_thit_kho_trung` | Thịt kho trứng | `pots/thit-kho-trung.png` | Nồi đất hai quai kho thịt ba chỉ & trứng luộc nâu óng, hành ớt | `256×256` | `58×58` | Transparent | `PotCard`, Confirmation (`eat_from_pot`) | `LẠNG Own` (`06-thit-kho-trung.png`) | LẠNG Own | **P0** | **Đã có & Đã kiểm chứng 2B** |
| `pot_ca_kho_to` | Cá kho tộ | `pots/ca-kho-to.png` | Nồi đất kho khúc cá màu cánh gián, lát ớt đỏ & hành lá | `256×256` | `58×58` | Transparent | `PotCard`, Confirmation | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4B) · Đã tích hợp runtime (Phase 2D.2) |
| `pot_canh_rau` | Canh rau thịt bằm | `pots/canh-rau.png` | Tô gốm kem canh rau ngót/rau cải xanh nấu thịt bằm | `256×256` | `58×58` | Transparent | `PotCard`, Home | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4B) · Đã tích hợp runtime (Phase 2D.2) |
| `pot_canh_chua` | Canh chua cá | `pots/canh-chua.png` | Tô canh chua cá lát cà chua đỏ, dọc mùng xanh, ngò ôm | `256×256` | `58×58` | Transparent | `PotCard`, Home | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4B) · Đã tích hợp runtime (Phase 2D.2) |
| `pot_mon_xao` | Món xào cơm nhà | `pots/mon-xao.png` | Đĩa sâu lòng món thịt xào rau củ đầy đặn ấm cúng | `256×256` | `58×58` | Transparent | `PotCard` (`xao`), Home | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4B) · Đã tích hợp runtime (Phase 2D.2) |

### 4.4 Nhóm 4 — Editorial Landscapes (`editorial/` · 3 file PNG)
| Asset ID | Tên tiếng Việt | Filename đề xuất | Mô tả hình ảnh | Kích thước gốc | Kích thước hiển thị | Nền | Vị trí sử dụng | Nguồn | Giấy phép | Ưu tiên | Trạng thái hiện tại |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `scene_hero_terrace` | Phong cảnh ruộng bậc thang | `editorial/hero-rice-terrace.png` | Ruộng bậc thang Việt Nam màu nước xanh sage/vàng non tan mờ sang trái & đáy, giữ nguyên tỷ lệ gốc (không kéo giãn) | `600×320` | `~170×92` | Transparent | Góc trên phải Hero `HomeScreen` | `LẠNG Own` (`07-phong-canh-ruong-bac-thang.png`) | LẠNG Own | **P0** | **Đã có & Đã kiểm chứng 2B** |
| `scene_voice_footer` | Dải làng quê đáy Voice Sheet | `editorial/voice-village-footer.png` | Dải ngang sông nước, đồng lúa xanh & cổng làng Việt Nam màu nước dịu sát cạnh dưới, phía trên tan mờ sang trong suốt (D09: giữ trọn mái cổng & rặng tre, 0% kéo giãn) | `800×280px` | `100% × ~72–96dp` (`pointerEvents="none"`) | Transparent | Chân `VoiceRecordingSheet` (Phase 4) | `LẠNG Own` (Batch 1) | LẠNG Own | **P1** | **Đã tích hợp Phase 2D.1** |
| `scene_pots_claypot` | Cụm nồi đất & bát cơm | `editorial/pots-claypot-stilllife.png` | Nồi đất đậy nắp cạnh bát cơm trắng và rau thơm | `640×240` | `~220×82` | Transparent | Trang trí phụ `PotsScreen` | `LẠNG Own` (Hoãn P2) | LẠNG Own | **P2** | Hoãn P2 (Không chặn Phase 6) |

### 4.5 Nhóm 5 — Botanical Decorations (`decorations/` · 2 file PNG)
| Asset ID | Tên tiếng Việt | Filename đề xuất | Mô tả hình ảnh | Kích thước gốc | Kích thước hiển thị | Nền | Vị trí sử dụng | Nguồn | Giấy phép | Ưu tiên | Trạng thái hiện tại |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `deco_botanical_sprig` | Cành lá trang trí | `decorations/botanical-sprig.png` | Nhánh lá trà/tre non màu nước rủ từ góc trên phải, giữ nguyên vùng trống 55% góc dưới trái | `256×256` | `64`–`76` | Transparent | `BottomSheetModal` góc trên phải | `LẠNG Own` (`08-canh-la-trang-tri.png`) | LẠNG Own | **P0** | **Đã có & Đã kiểm chứng 2B** |
| `deco_brand_leaf` | Chiếc lá thương hiệu | `decorations/brand-leaf.png` | Chiếc lá đơn hữu cơ màu xanh lá tươi gắn góc chữ G của **LẠNG** | `96×96` | `14×14` | Transparent | Wordmark **LẠNG** | `LẠNG Own` (Vector Phase 2D) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |

### 4.6 Nhóm 6 — Brand Identity (`brand/` · 2 file PNG)
| Asset ID | Tên tiếng Việt | Filename đề xuất | Mô tả hình ảnh | Kích thước gốc | Kích thước hiển thị | Nền | Vị trí sử dụng | Nguồn | Giấy phép | Ưu tiên | Trạng thái hiện tại |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `brand_lang_wordmark` | Logo chữ LẠNG | `brand/lang-wordmark.png` | Chữ **LẠNG** chuẩn chính tả `#214E39` kèm chiếc lá xanh trên chữ G | `360×108` | `~92×28` | Transparent | Header `HomeScreen`, `LoginScreen` | `LẠNG Own` (Vector Phase 2D) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| `brand_avatar_nature` | Avatar thiên nhiên mặc định | `brand/avatar-nature.png` | Phong cảnh đồng lúa & đồi cây Việt Nam màu nước ấm để cắt khung tròn | `256×256` | `38×38` / `56×56` | Solid | Header `HomeScreen`, `ProfileScreen` | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 1) · Đã tích hợp runtime (Phase 2D.1) |

### 4.7 Nhóm 7 — UI Icons & Cultural Line Icons (`icons/` · Chính xác 29 file PNG đơn sắc `#FFFFFF` dùng `tintColor`)
*(Tách đếm riêng từng file outline và fill — toàn bộ 23 UI icon do Antigravity sinh từ hình học SVG chuẩn ở Phase 2D, Chủ dự án không cần tạo qua ChatGPT.)*

| # | Asset ID | Tên tiếng Việt | Filename đề xuất (1 dòng = 1 file) | Cỡ gốc | Cỡ hiển thị | Nền | Vị trí sử dụng | Nguồn | Giấy phép | Ưu tiên | Trạng thái |
|---:|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `icon_tab_home` | Tab Hôm nay (Outline) | `icons/tab-home.png` | `64×64` | `22×22` | Transparent | Bottom Tab Bar | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 2 | `icon_tab_home_fill` | Tab Hôm nay (Fill) | `icons/tab-home-fill.png` | `64×64` | `22×22` | Transparent | Bottom Tab Bar (Active) | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 3 | `icon_tab_pot` | Tab Nồi của tôi (Outline) | `icons/tab-pot.png` | `64×64` | `22×22` | Transparent | Bottom Tab Bar | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 4 | `icon_tab_pot_fill` | Tab Nồi của tôi (Fill) | `icons/tab-pot-fill.png` | `64×64` | `22×22` | Transparent | Bottom Tab Bar (Active) | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 5 | `icon_tab_user` | Tab Cá nhân (Outline) | `icons/tab-user.png` | `64×64` | `22×22` | Transparent | Bottom Tab Bar | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 6 | `icon_tab_user_fill` | Tab Cá nhân (Fill) | `icons/tab-user-fill.png` | `64×64` | `22×22` | Transparent | Bottom Tab Bar (Active) | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 7 | `icon_tab_pantry` | Tab Tủ đồ (Outline) | `icons/tab-pantry.png` | `64×64` | `22×22` | Transparent | Sẵn sàng M6 | `LẠNG Own` (Vector) | LẠNG Own | **P2** | Vector Phase 2D (Hoãn P2) |
| 8 | `icon_tab_pantry_fill` | Tab Tủ đồ (Fill) | `icons/tab-pantry-fill.png` | `64×64` | `22×22` | Transparent | Sẵn sàng M6 (Active) | `LẠNG Own` (Vector) | LẠNG Own | **P2** | Vector Phase 2D (Hoãn P2) |
| 9 | `icon_mic` | Micro | `icons/mic.png` | `64×64` | `20`–`28` | Transparent | `CaptureBar`, `VoiceRecordingSheet` | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 10 | `icon_camera` | Máy ảnh | `icons/camera.png` | `64×64` | `20×20` | Transparent | `CaptureBar` (D03), Camera M5 | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 11 | `icon_keyboard` | Bàn phím | `icons/keyboard.png` | `64×64` | `20×20` | Transparent | `CaptureBar`, `VoiceRecordingSheet` | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 12 | `icon_stop` | Dừng ghi âm | `icons/stop.png` | `64×64` | `18×18` | Transparent | `VoiceRecordingSheet` | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 13 | `icon_sparkles` | AI Sparkles | `icons/sparkles.png` | `64×64` | `20×20` | Transparent | Header `ConfirmationCard` | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 14 | `icon_sliders` | Chỉnh chi tiết | `icons/sliders.png` | `64×64` | `18×18` | Transparent | Nút phụ `ConfirmationCard` | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 15 | `icon_edit` | Sửa nhanh | `icons/edit.png` | `64×64` | `16×16` | Transparent | `ConfirmationCard`, `ProfileScreen` | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 16 | `icon_check` | Dấu chọn | `icons/check.png` | `64×64` | `18×18` | Transparent | Primary CTA, Choice lists | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 17 | `icon_close` | Đóng / Hủy | `icons/close.png` | `64×64` | `18×18` | Transparent | Bottom Sheets, Voice Cancel | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 18 | `icon_plus` | Cộng / Tăng | `icons/plus.png` | `64×64` | `16×16` | Transparent | Stepper, QuickRepeat, `+ Thêm nồi` | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 19 | `icon_minus` | Trừ / Giảm | `icons/minus.png` | `64×64` | `16×16` | Transparent | Stepper | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 20 | `icon_chevron_right` | Mũi tên phải | `icons/chevron-right.png` | `64×64` | `16×16` | Transparent | Hàng điều hướng | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 21 | `icon_chevron_down` | Mũi tên mở rộng | `icons/chevron-down.png` | `64×64` | `16×16` | Transparent | Meal accordion, `PotCard` | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 22 | `icon_settings` | Cài đặt | `icons/settings.png` | `64×64` | `20×20` | Transparent | Header `ProfileScreen` | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 23 | `icon_torch` | Đèn pin | `icons/torch.png` | `64×64` | `18×18` | Transparent | `CameraCaptureModal` | `LẠNG Own` (Vector) | LẠNG Own | **P1** | Vector · Đã tích hợp runtime (Phase 2D.1) |
| 24 | `line_vn_terrace` | Line Ruộng bậc thang | `icons/vn-ruong-bac-thang.png` | `64×64` | `24×24` | Transparent | Họa tiết văn hóa | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |
| 25 | `line_vn_khue_van` | Line Khuê Văn Các | `icons/vn-khue-van-cac.png` | `64×64` | `24×24` | Transparent | Họa tiết văn hóa | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |
| 26 | `line_vn_pho` | Line Phở Hà Nội | `icons/vn-pho-ha-noi.png` | `64×64` | `24×24` | Transparent | Category / Empty accent | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |
| 27 | `line_vn_ca_kho` | Line Cá kho Vũ Đại | `icons/vn-ca-kho-vu-dai.png` | `64×64` | `24×24` | Transparent | Category / Empty accent | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |
| 28 | `line_vn_tea` | Line Búp chè | `icons/vn-bup-che.png` | `64×64` | `24×24` | Transparent | Category / Empty accent | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |
| 29 | `line_vn_fish_sauce` | Line Nước mắm | `icons/vn-nuoc-mam.png` | `64×64` | `24×24` | Transparent | Category / Empty accent | `vnlogos (MIT)` | MIT | **P2** | Có sẵn nguồn MIT (Hoãn P2) |

### 4.8 Nhóm 8 — Fallback Illustrations (`fallbacks/` · 6 file PNG)
| Asset ID | Tên tiếng Việt | Filename đề xuất | Mô tả hình ảnh | Kích thước gốc | Kích thước hiển thị | Nền | Vị trí sử dụng | Nguồn | Giấy phép | Ưu tiên | Trạng thái hiện tại |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `fallback_meal_bowl` | Bát món ăn chung | `fallbacks/meal-bowl.png` | Bát gốm mộc kem ấm đặt cạnh thìa sứ sạch, thanh lịch | `256×256` | `48×48` | Transparent | Fallback bữa ăn / món chưa rõ | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 1) · Đã tích hợp runtime (Phase 2D.1) |
| `fallback_packaged_item` | Đồ đóng gói / Nhãn M5 | `fallbacks/packaged-item.png` | Hũ/hộp thực phẩm màu kem ấm có ô kẻ bảng dinh dưỡng nhỏ (không chữ/logo hãng) | `256×256` | `44`–`52` | Transparent | Món riêng từ Ảnh ① Nhãn (`source='label'`) | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 1) · Đã tích hợp runtime (Phase 2D.1) |
| `fallback_veg_basket` | Rổ rau củ quả | `fallbacks/veg-basket.png` | Rổ mây tre đựng rau xanh & cà chua tươi | `256×256` | `44`–`80` | Transparent | Fallback nhóm Rau quả & Empty Pantry | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 1) · Đã tích hợp runtime (Phase 2D.1) |
| `fallback_protein_group` | Nhóm Đạm | `fallbacks/protein-group.png` | Khay gốm nhỏ bày thực phẩm giàu đạm tối giản | `256×256` | `44`–`52` | Transparent | Fallback nhóm Đạm | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 2) · Đã tích hợp runtime (Phase 2D.2) |
| `fallback_carb_group` | Nhóm Tinh bột | `fallbacks/carb-group.png` | Bát gốm nhỏ & nhành lúa chín vàng ấm | `256×256` | `44`–`52` | Transparent | Fallback nhóm Tinh bột | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 3) · Đã tích hợp runtime (Phase 2D.2) |
| `fallback_pot_clay` | Nồi đất chung | `fallbacks/pot-clay.png` | Nồi đất nâu ấm đậy nắp kín đặt trên rế mây | `256×256` | `58×58` | Transparent | Fallback `PotCard` chưa rõ món | `LẠNG Own` (ChatGPT 2C) | LẠNG Own | **P1** | Nguồn 2C đã nghiệm thu (Batch 4B) · Đã tích hợp runtime (Phase 2D.2) |

### 4.9 Nhóm 9 — Merchant Logos (`merchants/` · 7 file PNG — Hoãn tới M6)
| # | Asset ID | Tên tiếng Việt | Filename đề xuất (1 dòng = 1 file) | Cỡ gốc | Cỡ hiển thị | Nền | Vị trí sử dụng | Nguồn | Giấy phép | Ưu tiên | Trạng thái |
|---:|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `merchant_bhx` | Bách Hóa Xanh | `merchants/bach-hoa-xanh.png` | `96×96` | `20×20` | Solid | M6 Hóa đơn & Tủ đồ (`bhx`) | `vnlogos (Trademark)` | Trademark | **P2** | Có sẵn (Hoãn M6) |
| 2 | `merchant_winmart` | WinMart | `merchants/winmart.png` | `96×96` | `20×20` | Solid | M6 mở rộng | `vnlogos (Trademark)` | Trademark | **P2** | Có sẵn (Hoãn M6) |
| 3 | `merchant_coopmart` | Co.opmart | `merchants/coopmart.png` | `96×96` | `20×20` | Solid | M6 mở rộng | `vnlogos (Trademark)` | Trademark | **P2** | Có sẵn (Hoãn M6) |
| 4 | `merchant_aeon` | AEON | `merchants/aeon.png` | `96×96` | `20×20` | Solid | M6 mở rộng | `vnlogos (Trademark)` | Trademark | **P2** | Có sẵn (Hoãn M6) |
| 5 | `merchant_lotte_mart` | Lotte Mart | `merchants/lotte-mart.png` | `96×96` | `20×20` | Solid | M6 mở rộng | `vnlogos (Trademark)` | Trademark | **P2** | Có sẵn (Hoãn M6) |
| 6 | `merchant_go` | GO! | `merchants/go.png` | `96×96` | `20×20` | Solid | M6 mở rộng | `vnlogos (Trademark)` | Trademark | **P2** | Có sẵn (Hoãn M6) |
| 7 | `merchant_mm_mega` | MM Mega Market | `merchants/mm-mega-market.png` | `96×96` | `20×20` | Solid | M6 mở rộng | `vnlogos (Trademark)` | Trademark | **P2** | Có sẵn (Hoãn M6) |

*(Ghi chú: Chuỗi `Maxidi` không có file ảnh, được render trực tiếp bằng badge chữ trung tính trong component `BrandLogo` ở M6.)*

---

## 5. Trạng Thái Đóng Phase 2C, Tích Hợp Thực Tế Phase 2D.1 & Chuẩn Bị Phase 2D.2

### 5.1 Đóng Phase 2C — `CLOSED — Owner Accepted` (Kiểm kê thực tế 01/12/2026)
- **Đã nhận và xác minh đủ `58 / 58` ảnh nguồn** (0 thiếu, 0 thừa, 0 trùng SHA-256, 100% đọc được):
  - `docs/design/v2/samples/`: **`8 / 8` file P0** (Phase 2B — đã duyệt).
  - `docs/design/v2/raw_p1/`: **`50 / 50` file P1** (Phase 2C — `Batch 1: 10`, `Batch 2: 10`, `Batch 3: 11`, `Batch 4A: 9`, `Batch 4B: 10` — toàn bộ đã được Chủ dự án nghiệm thu).
- **24 tài nguyên P2 / M6** (`8` dishes MIT, `6` cultural lines MIT, `7` merchant logos Trademark, `2` icon tab Tủ đồ, `1` still-life phụ): vẫn giữ nguyên trạng thái **Hoãn**, chưa đưa vào runtime.

### 5.2 Baseline lịch sử Phase 2D.1 (`42` file PNG · `1.736,5 KB` — trước khi tích hợp Phase 2D.2)
*(Lưu ý: Đây là **mốc lịch sử Phase 2D.1** để đối chiếu trước/sau, KHÔNG phải số lượng runtime hiện tại; số lượng runtime hiện tại là **`82` PNG** tại mục 5.3.)*
- **18 hình màu nước (2D.1):** `8` mẫu Phase 2B (`samples/`) + `10` hình Phase 2C Batch 1 (`raw_p1/`) → tổng **`1.701,5 KB`** (32-bit RGBA Lossless theo **D08**; riêng `editorial/voice-village-footer.png` xuất chuẩn **`800×280px`** theo **D09**).
- **24 hình vector nội bộ (2D.1):** `2` biến thể Wordmark **LẠNG** (`lang-wordmark.png` Biến thể B đã khóa cho Home + `lang-wordmark-plain.png` Biến thể A giữ dự phòng — `300×96px`), `brand-leaf.png` (`96×96px`) và `21` UI icons monoline (`64×64px` `#FFFFFF`) → tổng **`35,0 KB`**.
- **Tổng dung lượng mốc lịch sử Phase 2D.1 (42 file):** **`1.736,5 KB` (`~1,70 MB`)** · **Độ phủ baseline 2D.1 trên 80 dòng `foods_v1.csv`:** **`5 Exact (6,25%)` · `3 Representative (3,75%)` · `72 Safe Fallback (90,00%)`**.

### 5.3 Đóng Phase 2D.2 — `CLOSED — Owner Accepted (02/12/2026)`
- **Tích hợp thực tế:** Đã xử lý và tích hợp đủ **`58 / 58`** ảnh nguồn P0/P1 (bổ sung **`40` ảnh Batch 2–4B**: `33` ingredients + `4` pots + `3` fallbacks, thu về `256×256px` + nén **PNG RGBA 32-bit Lossless D10**, `+2.617,4 KB` / `2,56 MB`).
- **Tổng tài nguyên runtime hiện tại:** **`82 / 82` PNG runtime** (`42` PNG baseline lịch sử 2D.1 bảo toàn 100% SHA-256 + `40` PNG 2D.2 mới = **`4.353,9 KB` / `4,25 MB`**), **`54` `AvailableIllustrationId`**, **`82` static `require()`**, `0` file P2/M6, `0` file `vnlogos Pro`.
- **Độ phủ thực tế (D11 — đo tự động trên 80 dòng `foods_v1.csv` cho cả `source_ref` và `name + state`):** **`40 Exact (50,00%)` · `33 Representative (41,25%)` · `7 Intentional Safe Fallback (8,75%)`**.
- **Nghiệm thu:** `61/61` automated tests PASS · Metro Android Export PASS (`82` PNG) · **Owner Visual Acceptance trên Samsung Galaxy S23 FE: PASS (02/12/2026)** — xem chi tiết tại [PHASE_2D2_WALKTHROUGH.md](PHASE_2D2_WALKTHROUGH.md).
