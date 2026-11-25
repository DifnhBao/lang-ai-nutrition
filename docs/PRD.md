# LẠNG — Đặc tả sản phẩm (PRD)

> Phiên bản tài liệu: 1.0 (25/11/2026) · Phạm vi: v1 → v2 · Tài liệu liên quan: [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md)

## 1. Tầm nhìn & định vị
**LẠNG** (1 lạng = 100g, trùng với chuẩn định lượng dinh dưỡng quốc tế) là app AI giúp người Việt ghi lại dinh dưỡng bữa ăn **cực nhanh và tự nhiên**: nói một câu, chụp một tấm ảnh, rồi xác nhận.

- **Định vị:** “Nói một câu, xong một bữa — tính đúng theo cách người Việt đi chợ và nấu ăn.”
- **Nỗi đau:** app đếm calo hiện nay nhập món Việt rất phiền, không hợp với thói quen đi chợ, nấu cơm nhà, nấu theo mẻ hay ước lượng bằng bát, lạng.
- **North Star:** (1) thời gian ghi một bữa < 10 giây; (2) tỷ lệ món được xác nhận mà không phải sửa.

## 2. Người dùng
| | Mô tả |
|---|---|
| **Nhóm lõi (v1)** | Người tập gym **tăng cân / tăng cơ**, **tự đi chợ, nấu theo mẻ** (ví dụ kho 1 cân thịt ăn 3 bữa), ăn đi ăn lại vài món quen. Cần đạt đủ kcal và **protein** mỗi ngày. Chủ dự án là người dùng thật (Samsung S23 FE). |
| Nhóm mở rộng (v2) | Giảm cân / ăn kiêng; ăn lành mạnh / kiểm soát dinh dưỡng. |

**Nguyên tắc thiết kế:** *làm trải nghiệm cho một nhóm, dựng kiến trúc cho nhiều nhóm.* Mục tiêu là một cấu hình linh hoạt (kcal, tỷ lệ macro, hướng trên/dưới ngưỡng). Cách phản hồi với nhóm lõi là nhắc phần **còn thiếu** (“còn thiếu 40g protein”), không phải cảnh báo ăn vượt.

## 3. Thuật ngữ
| Thuật ngữ | Định nghĩa |
|---|---|
| **Bữa ăn** (`meal_log`) | Một lần ăn, gồm nhiều dòng món. Mỗi dòng lưu bản chụp macro tại thời điểm ghi. |
| **Nồi** (`pot`) | Một **mẻ nấu**, tạo từ nguyên liệu **sống**. Có tổng dinh dưỡng; mỗi bữa ăn một phần (theo tỷ lệ, theo suất, hoặc theo gram chín). |
| **Tủ đồ** (`pantry`) | Danh sách **nguyên liệu lẻ** đã mua (ức gà, trứng, sữa chua, chuối...), đã khớp DB. Dùng để ưu tiên khi khớp món và để chọn nhanh. v1 **chưa trừ tồn kho**. |
| **Món riêng** | Thực phẩm do người dùng tạo (từ nhãn, từ phân rã món ghép, hoặc từ AI ước tính), chỉ người đó thấy. |
| **Thẻ xác nhận** | Màn hình hiện kết quả AI **đã khớp DB và đã tính sẵn macro**. Người dùng sửa bằng 1 chạm rồi bấm lưu. |
| **Sống / Chín** | Trạng thái của thực phẩm. DB lưu cả hai dạng cùng hệ số chín (`cooked_yield_factor`). |
| **Tỷ lệ thải bỏ** | Phần không ăn được (xương, vỏ). Dinh dưỡng luôn tính trên **100g phần ăn được** (`edible_ratio`). |
| **Hàng đợi món thiếu** | Danh sách món/nguyên liệu chưa có trong DB hoặc mới chỉ có AI ước tính, chờ bổ sung theo kiểu cuốn chiếu. |

## 4. Luồng cốt lõi
**Một nút nhập duy nhất** (giọng nói / chữ / ảnh) → AI bóc tách → **tra DB, khớp món và tính sẵn kcal/macro** → **Thẻ xác nhận** → lưu.

```mermaid
flowchart LR
    IN["Nút nhập: Giọng nói / Chữ / Ảnh"] --> P["AI bóc tách: tên, gram, sống/chín, độ tự tin, ý định"]
    P --> DB["Tra DB: Hybrid Search + tính macro"]
    DB --> C["Thẻ xác nhận: sửa 1 chạm, tính lại ngay"]
    C --> R{"Ý định"}
    R -->|"Ghi bữa ăn"| M["Nhật ký bữa ăn"]
    R -->|"Mua đồ lẻ"| L["Tủ đồ"]
    R -->|"Nấu Nồi"| N["Tạo Nồi từ nguyên liệu sống"]
    R -->|"Ăn từ Nồi"| B["Ghi một phần Nồi"]
    M --> D["Bảng tổng ngày: còn thiếu kcal / protein"]
    B --> D
```

### 4.1 Ba ý định (tách bạch)
| Ý định | Ví dụ | Kết quả |
|---|---|---|
| **Ghi bữa ăn** (`meal`) | “Trưa nay 2 bát cơm, 1 lạng thịt bò xào” | Bữa ăn mới |
| **Mua đồ lẻ** (`purchase`) | Chụp hóa đơn: ức gà, trứng, sữa chua, chuối | Thêm các dòng vào **Tủ đồ** (không tạo Nồi) |
| **Nấu Nồi** (`cook`) | “Kho 1 cân ba chỉ với 6 quả trứng” | Nồi mới từ nguyên liệu sống |
| **Ăn từ Nồi** (`eat_from_pot`) | “Ăn 1/3 nồi thịt kho với 2 bát cơm” | Bữa ăn có dòng tham chiếu Nồi |

**Chỉ tạo Nồi khi người dùng thật sự nấu thành một mẻ.** Hóa đơn hay tem cân mặc định là mua đồ lẻ.

### 4.2 Bốn tình huống chụp ảnh
| # | Tình huống | “Cái gì” | “Bao nhiêu” | Phiên bản |
|---|---|---|---|---|
| ① | Nhãn dinh dưỡng / bao bì | Tốt | **Có trên nhãn** (được đọc số) | **v1** |
| ② | Tem cân siêu thị / hóa đơn (**Bách Hóa Xanh, Maxidi**) | Tốt | Có trên tem/hóa đơn | **v1** |
| ③ | Đồ chợ không tem | Khá | Không có (nói/gõ thêm) | v1.5 |
| ④ | Món đã nấu | Món đơn giản thì khá | Rất yếu (khớp Nồi trước → khẩu phần quen → hỏi lại) | v2 |

Nơi khác ngoài Bách Hóa Xanh và Maxidi vẫn chạy ở chế độ “cố gắng hết sức” và luôn đi qua Thẻ xác nhận.

### 4.3 Sống / Chín
- Suy theo ngữ cảnh: các động từ **mua / nấu / đi chợ** ⇒ **sống**; động từ **ăn** ⇒ **chín**.
- Thẻ xác nhận luôn hiện nhãn **[Sống/Chín]**, đổi bằng 1 chạm và tính lại ngay.
- Trong luồng Nồi, nguyên liệu luôn là sống, nên không cần quy đổi.

### 4.4 Đơn vị Việt
1 lạng = 100g · lạng rưỡi = 150g · 1 cân = 1 kí = 1kg · cân hai = 1,2kg · nửa cân = 500g · bát = chén · khẩu phần quen do người dùng hiệu chỉnh (ví dụ “bát cơm của tôi = 180g”).

## 5. Nguyên tắc & ngoại lệ (bản chính thức)
1. **AI soạn sẵn, người dùng xác nhận.** Không bao giờ tự lưu kết quả AI chưa xác nhận. Dữ liệu ghi lúc offline cũng chỉ trở thành **bản nháp chờ xác nhận**.
2. **LLM / model nhìn ảnh không tự nghĩ ra số kcal.** Nó chỉ trả về tên món, gram, Sống/Chín, độ tự tin; dinh dưỡng tra từ DB.
   - **Ngoại lệ ① Đọc nhãn:** AI được **đọc** số kcal/macro in trên nhãn để lưu thành món riêng. Người dùng vẫn phải xác nhận khẩu phần in trên nhãn và đơn vị (trên 100g hay trên mỗi khẩu phần).
   - **Ngoại lệ ② Nguyên liệu chưa có trong DB:** AI được **ước tính**, nhưng luôn gắn cờ **“AI ước tính”** (hiện trên Thẻ xác nhận và trong nhật ký), và được đẩy vào hàng đợi món thiếu.
3. **Ảnh trả lời “cái gì”; “bao nhiêu” đến từ chữ trong ảnh, ngữ cảnh hoặc giọng nói.**
4. **Độ tự tin thấp thì hỏi lại tối đa một câu.**

## 6. Yêu cầu v1 (user stories + tiêu chí chấp nhận)

### F1. Hồ sơ & mục tiêu
- *Là người tập gym, tôi muốn app tự tính mục tiêu kcal/protein từ chỉ số cơ thể, để không phải tự tính.*
- **Tiêu chí chấp nhận:**
  - Nhập giới tính, năm sinh, chiều cao, cân nặng, mức vận động, hướng mục tiêu (tăng/giữ/giảm) → hiện kcal, protein, carb, fat theo **Mifflin-St Jeor**.
  - Mặc định khi tăng cân: +300 đến +500 kcal; protein 2,0 g/kg; fat 25% tổng kcal; carb là phần còn lại.
  - Cho phép **ghi đè** từng chỉ tiêu.
  - Có thể khai khẩu phần quen (bát cơm = 180g...) và mức dầu quen dùng.

### F2. Nhập chữ & giọng nói
- *Tôi muốn nói hoặc gõ tự nhiên bằng tiếng Việt để ghi bữa ăn.*
- **Tiêu chí chấp nhận:**
  - Nút micro **nhấn giữ để nói** (tối đa 30 giây) và ô gõ chữ dùng chung một luồng xử lý.
  - Hiểu đúng đơn vị và tên địa phương ở mục 4.4 (chén, ba rọi, hột vịt, kí...).
  - Hiện bản chép lời.
  - **Mục tiêu độ trễ p50 < 3 giây** kể từ khi thả nút đến khi có Thẻ xác nhận đầy đủ (chỉ ghi nhận, không phải ngưỡng bắt buộc).

### F3. Thẻ xác nhận
- **Tiêu chí chấp nhận:**
  - Mỗi dòng hiện: món đã khớp (kèm nguồn dữ liệu), gram, [Sống/Chín], kcal và P/C/F.
  - Khớp chưa chắc thì hiện tối đa **3 ứng viên** để chọn.
  - Sửa gram hoặc trạng thái thì tính lại ngay, không gọi lại AI.
  - Dòng có cờ `ai_estimate` hoặc `oil_suggestion` được **đánh dấu rõ**.
  - Có tối đa **1 câu hỏi lại** khi độ tự tin thấp.
  - Có nút **“Đưa vào bộ eval”**.

### F4. Nồi
- **Tiêu chí chấp nhận:**
  - Tạo Nồi từ nguyên liệu sống (nói/gõ, hoặc chọn từ Tủ đồ).
  - Nếu chưa thấy dầu/mỡ, tự thêm dòng **“Dầu ăn: ~1 thìa”** (gợi ý theo kiểu nấu kho/xào/chiên). Sửa hoặc xoá bằng 1 chạm; app ghi nhớ mức dầu quen dùng.
  - Chia khẩu phần **theo tỷ lệ/suất** (“1/3 nồi”, “chia 4 hộp”); nếu nhập **tổng gram chín** thì cho ghi theo gram.
  - Hiện phần còn lại của Nồi (ước tính); có thể đánh dấu Nồi đã hết.

### F5. Ảnh ① Nhãn → Món riêng
- **Tiêu chí chấp nhận:**
  - Chụp bảng dinh dưỡng → đọc kcal/P/C/F và khẩu phần → người dùng xác nhận đơn vị → lưu thành món riêng (`source=label`).
  - Lần sau món này xuất hiện trong “ăn lại 1 chạm”.

### F6. Ảnh ② Tem cân / Hóa đơn → Tủ đồ
- **Tiêu chí chấp nhận:**
  - Chụp tem cân hoặc hóa đơn Bách Hóa Xanh / Maxidi → danh sách nguyên liệu kèm khối lượng → xác nhận → vào Tủ đồ, hoặc làm nguyên liệu cho Nồi nếu người dùng đang nấu.
  - Tên viết tắt trên hóa đơn (ví dụ “UC GA PHI LE”) được ánh xạ qua bảng tên đồng nghĩa loại `receipt_abbrev`; mỗi lần người dùng sửa thì bảng này học thêm.

### F7. Tủ đồ
- **Tiêu chí chấp nhận:**
  - Xem và lưu trữ (archive) các nguyên liệu lẻ.
  - Khi ghi bữa ăn hay tạo Nồi, món trong Tủ đồ **được ưu tiên khi khớp** và hiện sẵn để chọn nhanh.
  - **Không trừ tồn kho** ở v1.

### F8. Ăn lại 1 chạm & Bảng tổng ngày
- **Tiêu chí chấp nhận:**
  - Có danh sách món/bữa gần đây và món riêng; chạm 1 lần là ghi (không gọi AI).
  - Màn hình “Hôm nay” hiện kcal/P/C/F đã ăn so với mục tiêu và **phần còn thiếu**.

### F9. Món chưa có trong DB (dự phòng 4 tầng)
1. Khớp mờ + tên đồng nghĩa → hiện top 3 ứng viên.
2. Món ghép → AI phân rã thành nguyên liệu đã có trong DB → xác nhận → lưu thành món riêng.
3. Nguyên liệu đơn chưa có → AI ước tính, **gắn cờ** → gợi ý chụp nhãn hoặc nhập tay.
4. Mọi lần rơi vào dự phòng → ghi vào **hàng đợi món thiếu**.

### F10. Nhắc giờ ăn
- **Tiêu chí chấp nhận:** đặt giờ nhắc (mặc định sáng/trưa/tối); nhận thông báo **cục bộ**; chạm vào thông báo thì mở nút nhập.

### F11. Offline (mốc cuối của v1)
- **Tiêu chí chấp nhận:**
  - Mất mạng: ghi âm/chụp được giữ tạm trên máy; khi có mạng thì tự xử lý thành **bản nháp chờ xác nhận**.
  - “Ăn lại 1 chạm” ghi được offline và đồng bộ sau.
  - **Không tạo bản ghi trùng** khi gửi lại (One-Way Outbox + Idempotency Key).
  - Không làm đồng bộ hai chiều.

### F12. Bộ đánh giá AI
- **Tiêu chí chấp nhận:**
  - Có bộ mẫu kèm đáp án đúng cho hai loại: **match** (tên → món) và **parse** (chữ/âm thanh/ảnh → danh sách món).
  - Runner so sánh **`trgm_only` với `hybrid`**.
  - Xuất báo cáo chỉ số.
  - Bộ mẫu xây theo kiểu **cuốn chiếu**: khởi tạo khoảng 30–40 mẫu, hướng tới khoảng 140 mẫu.

## 7. Lộ trình phiên bản
| Phiên bản | Nội dung |
|---|---|
| **v1** (khoảng 6–8 tuần, chỉ Android, chỉ chủ dự án dùng) | F1–F12 |
| **v1.5** | Ảnh ③ đồ chợ không tem · **Web** (Next.js, dùng chung Supabase và tài khoản): báo cáo tuần, sửa Nồi, món riêng, Tủ đồ · **Tự hiệu chỉnh mục tiêu** theo cân nặng thực tế sau 2–3 tuần (thêm nhật ký cân nặng) |
| **v2** | Ảnh ④ món đã nấu · Chụp kèm nói · Tủ đồ có tồn kho (trừ dần khi ăn) · Gợi ý bữa ăn để lấp phần còn thiếu dựa trên Tủ đồ · Mở rộng sang nhóm giảm cân / ăn lành mạnh |

### Nên tránh
Tự train model nhận diện món ăn · Tự xây DB mã vạch Việt Nam · Chatbot huấn luyện viên trò chuyện tự do · Mạng xã hội / bảng xếp hạng · Tích hợp đồng hồ thông minh / Apple Health · Thực đơn tự động cả tuần · Tính tiền đi chợ · Offline đầy đủ có đồng bộ hai chiều · Hội thoại giọng nói thời gian thực · Đa ngôn ngữ.

## 8. Dữ liệu dinh dưỡng
- **DB lai**, thứ tự ưu tiên: **Bảng thành phần thực phẩm Việt Nam** (Viện Dinh dưỡng) → **USDA FoodData Central** (bù chỗ trống, cung cấp hệ số sống/chín) → **AI ước tính** (gắn cờ).
- Mỗi dòng lưu: dinh dưỡng trên 100g phần ăn được, tỷ lệ thải bỏ, hệ số chín, tên đồng nghĩa, nguồn, độ tin cậy.
- **Cuốn chiếu:** khởi tạo **50–80 món chủ dự án ăn thật**, bồi đắp dần tới khoảng 200–300 món.
- Bảng PDF được chuyển sang dữ liệu với sự hỗ trợ của AI, rồi **người duyệt lại** trước khi nạp.

## 9. Chỉ số ghi nhận (tư liệu CV, không phải ngưỡng bắt buộc)
- Độ chính xác khớp món: top-1, recall@3, MRR (so sánh `trgm_only` với `hybrid`).
- Độ chính xác bóc tách: F1 theo món, sai số gram trung bình, độ chính xác Sống/Chín và ý định.
- Độ trễ p50/p95 (tách riêng các bước LLM / embed / match).
- Chi phí ước tính mỗi lần ghi; thời gian ghi một bữa; tỷ lệ món phải sửa.

## 10. Quyền riêng tư, chi phí, demo
- **Mặc định không lưu** file âm thanh/ảnh gốc; chỉ giữ bản chép lời và JSON. File gốc chỉ được lưu khi người dùng bấm “Đưa vào bộ eval” (bucket riêng tư).
- **Giai đoạn tự dùng:** dùng free-tier Gemini; chấp nhận rằng dữ liệu free-tier có thể bị dùng để cải thiện sản phẩm.
- **Demo công khai:** chuyển sang gói trả phí theo lượng dùng + giới hạn số lần gọi AI mỗi người mỗi ngày + cảnh báo ngân sách + tài khoản demo (email/mật khẩu) có sẵn dữ liệu mẫu.
- **Đăng nhập:** Google (Supabase OAuth). Mỗi người chỉ thấy dữ liệu của mình (RLS).
