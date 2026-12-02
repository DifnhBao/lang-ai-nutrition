# LẠNG — Báo cáo Tổng kết Benchmark & Vận hành v1

- Thời điểm tổng hợp: `2026-12-02 17:59:12`
- Quy mô DB dinh dưỡng chung (`foods.owner_id IS NULL`): **98 thực phẩm** (VN FCT + USDA, embedding 768 chiều)
- Nguồn dữ liệu: chạy thật trên Supabase `lang-dev` + Edge Functions production (`/match`, `/parse`) + telemetry `ai_calls` & `meal_logs`.

---

## 1. Hybrid Search (`trgm_only` vs `hybrid` — `pg_trgm` + `pgvector` HNSW + RRF)

_Nguồn báo cáo chi tiết: `2026-12-02-match.md`_

### 1.1 Tổng quan

| Mode | Top-1 Accuracy | Recall@3 | MRR | Rỗng (0 kết quả) | p50 latency (ms) | p95 latency (ms) |
|---|---:|---:|---:|---:|---:|---:|
| `trgm_only` | **96.3%** (52/54) | 96.3% (52/54) | 0.9630 | 1 | 220.0 | 567.4 |
| `hybrid` | **94.4%** (51/54) | 98.2% (53/54) | 0.9630 | 0 | 562.0 | 620.8 |

### 1.2 Phân rã theo nhóm truy vấn (Tag)

| Tag | Số mẫu | `trgm_only` Top-1 / R@3 / Empty | `hybrid` Top-1 / R@3 / Empty |
|---|---:|---:|---:|
| `receipt_abbrev` | 8 | 100.0% / 100.0% / 0 | 100.0% / 100.0% / 0 |
| `regional` | 18 | 100.0% / 100.0% / 0 | 100.0% / 100.0% / 0 |
| `semantic` | 7 | 71.4% / 71.4% / 1 | 85.7% / 85.7% / 0 |
| `short` | 8 | 100.0% / 100.0% / 0 | 87.5% / 100.0% / 0 |
| `standard` | 8 | 100.0% / 100.0% / 0 | 100.0% / 100.0% / 0 |
| `typo` | 6 | 100.0% / 100.0% / 0 | 83.3% / 100.0% / 0 |

---

## 2. Chất lượng bóc tách `/parse`

### 2.1 Bộ chuẩn `parse_text_v1.jsonl` (chữ — đa ý định: meal / cook / eat_from_pot / composite / unknown)

_Nguồn báo cáo chi tiết: `2026-12-02-parse-text.md`_

| Chỉ số | Kết quả |
|---|---:|
| **Intent Accuracy** | **100.0%** (8/8) |
| **Item F1** (Precision / Recall) | **0.8780** (0.9474 / 0.8182) |
| **Gram MAE (%)** | **4.95%** |
| **State (Sống/Chín) Accuracy** | **100.0%** |
| **Flag Accuracy** (`ai_estimate`…) | `85.7%` |
| **Số lượt nâng cấp `LLM_MODEL_HARD`** | `0` |

| Pha xử lý | p50 (ms) | p95 (ms) |
|---|---:|---:|
| `llm` | 1649.0 | 2686.5 |
| `embed` | 341.0 | 554.4 |
| `match` | 247.5 | 481.4 |
| **`total`** | **2996.0** | **4355.6** |

- Chi phí ước tính trung bình/lần gọi: **\$0.000333** (~**8.50 VND**)
- Tổng chi phí đợt chạy: `\$0.002667`

### 2.2 Mẫu thật kéo về từ thiết bị S23 FE (`pulled_samples.jsonl` — opt-in từ `eval_samples`)

_Nguồn báo cáo chi tiết: `2026-12-02-parse-pulled.md`_

| Chỉ số | Kết quả |
|---|---:|
| **Intent Accuracy** | **100.0%** (1/1) |
| **Label Basis Accuracy** | **100.0%** (1/1) |
| **Label kcal MAE (abs / %)** | **0.00 kcal** (0.00%) |
| **Label Macro MAE (P / C / F)** | **1.00g / 0.00g / 0.00g** |
| **Serving Size MAE (%)** | `N/A` |
| **Số lượt nâng cấp `LLM_MODEL_HARD`** | `0` |

| Pha xử lý | p50 (ms) | p95 (ms) |
|---|---:|---:|
| `llm` | 3564.0 | 3564.0 |
| `embed` | 0.0 | 0.0 |
| `match` | 0.0 | 0.0 |
| **`total`** | **3976.0** | **3976.0** |

- Chi phí ước tính trung bình/lần gọi: **\$0.000209** (~**5.33 VND**)
- Tổng chi phí đợt chạy: `\$0.000209`

### 2.3 Trạng thái các bộ dataset media mẫu khung (minh bạch — không bịa số liệu)

| Dataset | Loại | Số mẫu khung | File media cục bộ hiện có | Trạng thái |
|---|---|---:|---:|---|
| `parse_audio_v1.jsonl` | Giọng nói (audio) | 12 | 0 | Chưa có file cục bộ (bỏ qua khi chạy eval) |
| `parse_label_v1.jsonl` | Ảnh ① Nhãn dinh dưỡng | 12 | 0 | Chưa có file cục bộ (bỏ qua khi chạy eval) |
| `parse_receipt_v1.jsonl` | Ảnh ② Hóa đơn / Tem cân | 12 | 0 | Chưa có file cục bộ (bỏ qua khi chạy eval) |

---

## 3. Vận hành thực tế từ Supabase (`ai_calls`, `meal_logs`, `eval_samples`)

### 3.1 Tổng quan Telemetry & Chỉ số North Star

| Chỉ số | Giá trị đo thực tế |
|---|---:|
| Tổng số lần gọi AI (`ai_calls`) | **76** |
| Tỷ lệ thành công (`success = true`) | **89.5%** (68/76) |
| Tỷ lệ nâng cấp `LLM_MODEL_HARD` (`escalated = true`) | **13.2%** (10/76) |
| Tổng token tiêu thụ (prompt / output) | `170,830` / `23,341` |
| Chi phí ước tính trung bình / lần gọi | **\$0.000261** (~**6.65 VND**) |
| Tổng chi phí ước tính toàn bộ `ai_calls` | `\$0.019815` |
| Tổng số bữa ăn đã ghi (`meal_logs`) | **11** |
| Tỷ lệ bữa **không cần sửa** (`1 - avg(was_edited)`) — toàn bộ | **90.9%** (10/11) |
| Tỷ lệ bữa **không cần sửa** — riêng bữa qua AI (`text`/`audio`/`image`) | **88.9%** (9 bữa AI) |
| Số mẫu thu được từ nút opt-in **Đưa vào bộ eval** (`eval_samples`) | **1** (`text=0`, `audio=0`, `image_label=1`, `image_receipt=0`) |

### 3.2 Độ trễ `p50 / p95` & Chi phí theo phương thức nhập (`ai_calls`)

| `input_kind` | Số lượt | Thành công | Escalated | Total p50 (ms) | Total p95 (ms) | LLM p50 (ms) | LLM p95 (ms) | Chi phí TB (USD / VND) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `text` | 46 | 93.5% | 2.2% | **3280.5** | 8785.0 | 1667.0 | 3229.4 | \$0.000273 (6.96đ) |
| `audio` | 10 | 100.0% | 10.0% | **4250.0** | 14411.5 | 2646.5 | 3353.8 | \$0.000282 (7.18đ) |
| `image` | 20 | 75.0% | 40.0% | **8038.0** | 23996.7 | 2943.0 | 10476.8 | \$0.000222 (5.67đ) |
| **`all`** | **76** | **89.5%** | **13.2%** | **3583.0** | **21997.2** | 1925.0 | 4531.5 | **\$0.000261** (6.65đ) |

### 3.3 Phân rã nhật ký bữa ăn theo nguồn nhập (`meal_logs`)

| `input_kind` | Số bữa | Không phải sửa | Tỷ lệ không phải sửa |
|---|---:|---:|---:|
| `audio` | 4 | 4 | 100.0% |
| `quick_repeat` | 2 | 2 | 100.0% |
| `text` | 5 | 4 | 80.0% |

### 3.4 Phân bố model đã gọi (`ai_calls`)

| Model | Số lượt |
|---|---:|
| `gemini-3.5-flash-lite` | 76 |
