# Thư mục lưu tệp ghi âm Eval cục bộ (`tools/eval/audio/`)

> Các tệp âm thanh thật (`*.m4a`, `*.mp4`, `*.aac`, `*.wav`, `*.mp3`) đã được đưa vào `.gitignore` để giữ giọng nói cá nhân hoàn toàn cục bộ, không đẩy lên Git.

## Cách tự thu 10–12 đoạn nói thực tế trên Samsung S23 FE và chạy Eval

1. Mở ứng dụng **Ghi âm (Voice Recorder)** có sẵn trên Samsung S23 FE (định dạng mặc định là `.m4a`).
2. Lần lượt đọc tự nhiên 12 câu mẫu theo trường `"script"` trong `tools/eval/datasets/parse_audio_v1.jsonl` (nên thu vài câu trong bếp hoặc có tiếng quạt/nấu ăn nhẹ để sát thực tế).
3. Đổi tên các file thành `pa01.m4a` → `pa12.m4a` và chép vào thư mục `tools/eval/audio/` này.
4. Chạy bộ eval giọng nói từ thư mục `tools/`:
   ```powershell
   .\.venv\Scripts\python -m eval.run --suite parse --dataset eval/datasets/parse_audio_v1.jsonl
   ```
5. Xem bảng điểm (Intent Accuracy, Item F1, Gram MAE %, State Accuracy, p50/p95 `llm/embed/match/total`, chi phí/lần gọi) trong terminal và báo cáo Markdown tại `tools/eval/reports/YYYY-MM-DD-parse.md`.

*(Nếu bạn mới thu trước 3–5 file, runner sẽ tự chạy các file đã có và bỏ qua các file chưa thu.)*
