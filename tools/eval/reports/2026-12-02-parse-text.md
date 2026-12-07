# LẠNG — Báo cáo Eval `parse` (2026-12-02)

- Thời điểm chạy: `2026-12-02 17:59:01`
- Dataset: `parse_text_v1.jsonl` (8 mẫu chạy, 0 mẫu bỏ qua)

## 1. Chất lượng bóc tách

| Chỉ số | Kết quả |
|---|---:|
| **Intent Accuracy** | **100.0%** (8/8) |
| **Item F1** (Precision / Recall) | **0.8780** (0.9474 / 0.8182) |
| **Gram MAE (%)** | **4.95%** |
| **State (Sống/Chín) Accuracy** | **100.0%** |
| **Flag Accuracy** (`ai_estimate`…) | `85.7%` |
| **Số lượt nâng cấp `LLM_MODEL_HARD`** | `0` |

## 2. Độ trễ & Chi phí ước tính

| Pha xử lý | p50 (ms) | p95 (ms) |
|---|---:|---:|
| `llm` | 1649.0 | 2686.5 |
| `embed` | 341.0 | 554.4 |
| `match` | 247.5 | 481.4 |
| **`total`** | **2996.0** | **4355.6** |

- Chi phí ước tính trung bình/lần gọi: **\$0.000333** (~**8.50 VND**)
- Tổng chi phí đợt chạy: `\$0.002667`

## 3. Chi tiết từng mẫu

| ID | Loại | Khớp món | Item F1 | Gram MAE % | State | Total (ms) | LLM (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| `pt01` | `text` | 3/3 | 1.00 | 0.0% | 3/3 | 3184 | 1729 |
| `pt02` | `text` | 3/4 | 0.75 | 0.0% | 3/3 | 3002 | 2069 |
| `pt03` | `text` | 1/1 | 1.00 | 0.0% | 1/1 | 2227 | 1075 |
| `pt04` | `text` | 3/3 | 1.00 | 0.0% | 3/3 | 2990 | 1675 |
| `pt05` | `text` | 2/2 | 1.00 | 0.0% | 2/2 | 2638 | 1617 |
| `pt06` | `text` | 1/1 | 1.00 | 0.0% | 1/1 | 2010 | 1623 |
| `pt07` | `text` | 1/4 | 0.40 | 75.0% | 1/1 | 3900 | 1113 |
| `pt08` | `text` | 4/4 | 1.00 | 2.3% | 4/4 | 4601 | 3019 |
