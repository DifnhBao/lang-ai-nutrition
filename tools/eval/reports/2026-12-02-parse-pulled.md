# LẠNG — Báo cáo Eval `parse` (2026-12-02)

- Thời điểm chạy: `2026-12-02 17:56:31`
- Dataset: `pulled_samples.jsonl` (1 mẫu chạy, 0 mẫu bỏ qua)

## 1. Chất lượng bóc tách

| Chỉ số | Kết quả |
|---|---:|
| **Intent Accuracy** | **100.0%** (1/1) |
| **Label Basis Accuracy** | **100.0%** (1/1) |
| **Label kcal MAE (abs / %)** | **0.00 kcal** (0.00%) |
| **Label Macro MAE (P / C / F)** | **1.00g / 0.00g / 0.00g** |
| **Serving Size MAE (%)** | `N/A` |
| **Số lượt nâng cấp `LLM_MODEL_HARD`** | `0` |

## 2. Độ trễ & Chi phí ước tính

| Pha xử lý | p50 (ms) | p95 (ms) |
|---|---:|---:|
| `llm` | 3564.0 | 3564.0 |
| `embed` | 0.0 | 0.0 |
| `match` | 0.0 | 0.0 |
| **`total`** | **3976.0** | **3976.0** |

- Chi phí ước tính trung bình/lần gọi: **\$0.000209** (~**5.33 VND**)
- Tổng chi phí đợt chạy: `\$0.000209`

## 3. Chi tiết từng mẫu

| ID | Basis | kcal err | P / C / F err (g) | Total (ms) | LLM (ms) |
|---|---|---:|---:|---:|---:|
| `pulled_62637543` | OK (`per_100g`) | 0.0 (0.0%) | 1.0 / 0.0 / 0.0 | 3976 | 3564 |
