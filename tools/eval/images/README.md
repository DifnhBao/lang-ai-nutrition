# Thư mục lưu ảnh Eval cục bộ (`tools/eval/images/`)

> Các tệp ảnh thật (`*.jpg`, `*.jpeg`, `*.png`, `*.webp`, `*.heic`) đã được đưa vào `.gitignore` để giữ ảnh cá nhân hoàn toàn cục bộ, không đẩy lên Git.

## Cách chụp 10–15 ảnh nhãn thật trên Samsung S23 FE và chạy Eval

1. Dùng camera trên Samsung S23 FE chụp rõ bảng **Thông tin dinh dưỡng (Nutrition Facts)** của 10–15 sản phẩm đóng gói bạn dùng thật hằng ngày (whey, sữa tươi, yến mạch, sữa chua, bơ đậu phộng, bánh mì nguyên cám, thanh protein...).
2. Chép ảnh vào thư mục `tools/eval/images/` này và đặt tên khớp với trường `"image_path"` trong `tools/eval/datasets/parse_label_v1.jsonl` (`pl01.jpg` → `pl12.jpg`, hoặc thêm mẫu `pl13.jpg`...).
3. Cập nhật lại các con số thật trong `"expected_label"` của `parse_label_v1.jsonl` theo đúng số in trên bao bì sản phẩm nhà bạn (chú ý phân biệt `per_100g` vs `per_serving` và `serving_size_g`).
4. Chạy bộ eval ảnh nhãn từ thư mục `tools/`:
   ```powershell
   .\.venv\Scripts\python -m eval.run --suite parse --dataset eval/datasets/parse_label_v1.jsonl
   ```
5. Xem bảng chỉ số (Intent Accuracy, Basis Accuracy, sai số kcal abs & %, sai số P/C/F theo gram, p50/p95 độ trễ LLM & tổng, chi phí/lần gọi) trong terminal và báo cáo Markdown tại `tools/eval/reports/YYYY-MM-DD-parse.md`.

## Cách chụp 10–15 ảnh tem cân & hóa đơn thật (Bách Hóa Xanh, Maxidi) và chạy Eval

1. Chụp rõ tem cân khay thịt/cá/rau hoặc hóa đơn giấy đi chợ thật từ **Bách Hóa Xanh**, **Maxidi** (hoặc siêu thị khác) trên Samsung S23 FE.
2. Chép ảnh vào thư mục `tools/eval/images/` này và đặt tên khớp với trường `"image_path"` trong `tools/eval/datasets/parse_receipt_v1.jsonl` (`pr01.jpg` → `pr12.jpg`, hoặc thêm mẫu `pr13.jpg`...).
3. Cập nhật lại `"expected_store"` (`bhx` | `maxidi` | `other`) và danh sách `"expected_items"` (`food_name`, `raw_label`, `state`, `grams`) theo đúng nội dung trên hóa đơn/tem cân thật (lưu ý: **không** đưa túi nilon, giảm giá, nước rửa chén hay đồ gia dụng vào `expected_items` để kiểm tra khả năng lọc dòng rác).
4. Chạy bộ eval ảnh hóa đơn / tem cân từ thư mục `tools/`:
   ```powershell
   .\.venv\Scripts\python -m eval.run --suite parse --dataset eval/datasets/parse_receipt_v1.jsonl
   ```
5. Xem bảng chỉ số (Store Accuracy, Intent Accuracy, Item F1, Gram MAE %, Receipt Match Top-1, State Accuracy, p50/p95 độ trễ tách riêng `llm / embed / match / total`, chi phí/lần gọi) trong terminal và báo cáo Markdown tại `tools/eval/reports/YYYY-MM-DD-parse.md`.

*(Mẹo: nếu cài thêm `pip install pillow` vào `tools/.venv`, runner sẽ tự resize ảnh về cạnh dài ≤ 1024px và nén JPEG chất lượng 0.7 giống hệt đường ống trên app Android; nếu chưa cài Pillow, runner gửi trực tiếp tệp ảnh cục bộ. Runner tự bỏ qua các dòng chưa có ảnh tương ứng.)*
