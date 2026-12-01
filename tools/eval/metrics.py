"""Các hàm tính chỉ số đánh giá thuần (pure Python) cho bộ eval của LẠNG."""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any, Mapping, Sequence

from ingest.common import vn_norm


@dataclass(frozen=True)
class MatchEvalItem:
    id: str
    query: str
    state: str | None
    expected_food_id: str
    expected_name_vi: str
    tags: tuple[str, ...]
    candidates: tuple[Mapping[str, Any], ...]
    latency_ms: float

    @property
    def rank(self) -> int | None:
        for idx, cand in enumerate(self.candidates, start=1):
            if cand.get("food_id") == self.expected_food_id:
                return idx
        return None

    @property
    def top1_hit(self) -> bool:
        return self.rank == 1

    @property
    def hit_at_3(self) -> bool:
        return self.rank is not None and self.rank <= 3

    @property
    def top1_candidate(self) -> Mapping[str, Any] | None:
        return self.candidates[0] if self.candidates else None


def percentile(values: Sequence[float], p: float) -> float:
    """Tính phân vị p (0..100) theo nội suy tuyến tính."""
    if not values:
        return 0.0
    if p <= 0:
        return float(min(values))
    if p >= 100:
        return float(max(values))

    ordered = sorted(float(v) for v in values)
    n = len(ordered)
    pos = (p / 100.0) * (n - 1)
    lo = math.floor(pos)
    hi = math.ceil(pos)
    if lo == hi:
        return ordered[lo]
    frac = pos - lo
    return ordered[lo] + (ordered[hi] - ordered[lo]) * frac


def _summarize_numbers(values: Sequence[float]) -> dict[str, float] | None:
    if not values:
        return None
    return {
        "count": float(len(values)),
        "min": round(min(values), 5),
        "p10": round(percentile(values, 10), 5),
        "p50": round(percentile(values, 50), 5),
        "p90": round(percentile(values, 90), 5),
        "max": round(max(values), 5),
    }


def compute_match_metrics(
    items: Sequence[MatchEvalItem],
    k: int = 3,
) -> dict[str, Any]:
    """Tính Top-1 Accuracy, Recall@k, MRR, p50/p95 latency và phân rã theo tag."""
    total = len(items)
    if total == 0:
        return {
            "total": 0,
            "top1_hits": 0,
            "top1_accuracy": 0.0,
            "recall_at_k_hits": 0,
            "recall_at_k": 0.0,
            "k": k,
            "mrr": 0.0,
            "empty_results": 0,
            "p50_latency_ms": 0.0,
            "p95_latency_ms": 0.0,
            "mean_latency_ms": 0.0,
            "by_tag": {},
            "score_stats": {"hits": {}, "misses": {}},
        }

    top1_hits = 0
    recall_hits = 0
    rr_sum = 0.0
    empty_results = 0
    latencies: list[float] = []

    hit_scores: list[float] = []
    hit_trgm: list[float] = []
    hit_vec: list[float] = []

    miss_scores: list[float] = []
    miss_trgm: list[float] = []
    miss_vec: list[float] = []

    by_tag_buckets: dict[str, list[MatchEvalItem]] = {}

    for item in items:
        latencies.append(float(item.latency_ms))
        if not item.candidates:
            empty_results += 1

        rank = item.rank
        if rank == 1:
            top1_hits += 1
        if rank is not None and rank <= k:
            recall_hits += 1
        if rank is not None:
            rr_sum += 1.0 / rank

        top1 = item.top1_candidate
        if top1 is not None:
            sc = float(top1.get("score", 0.0))
            ts = float(top1.get("trgm_sim", 0.0))
            vd = top1.get("vec_dist")
            if rank == 1:
                hit_scores.append(sc)
                hit_trgm.append(ts)
                if vd is not None:
                    hit_vec.append(float(vd))
            else:
                miss_scores.append(sc)
                miss_trgm.append(ts)
                if vd is not None:
                    miss_vec.append(float(vd))

        for tag in item.tags:
            by_tag_buckets.setdefault(tag, []).append(item)

    by_tag: dict[str, dict[str, Any]] = {}
    for tag, bucket in sorted(by_tag_buckets.items()):
        b_total = len(bucket)
        b_top1 = sum(1 for it in bucket if it.rank == 1)
        b_rk = sum(1 for it in bucket if it.rank is not None and it.rank <= k)
        b_mrr = sum((1.0 / it.rank) if it.rank is not None else 0.0 for it in bucket) / b_total
        b_empty = sum(1 for it in bucket if not it.candidates)
        by_tag[tag] = {
            "total": b_total,
            "top1_hits": b_top1,
            "top1_accuracy": round(b_top1 / b_total, 4),
            "recall_at_k_hits": b_rk,
            "recall_at_k": round(b_rk / b_total, 4),
            "mrr": round(b_mrr, 4),
            "empty_results": b_empty,
        }

    return {
        "total": total,
        "top1_hits": top1_hits,
        "top1_accuracy": round(top1_hits / total, 4),
        "recall_at_k_hits": recall_hits,
        "recall_at_k": round(recall_hits / total, 4),
        "k": k,
        "mrr": round(rr_sum / total, 4),
        "empty_results": empty_results,
        "p50_latency_ms": round(percentile(latencies, 50), 1),
        "p95_latency_ms": round(percentile(latencies, 95), 1),
        "mean_latency_ms": round(sum(latencies) / total, 1),
        "by_tag": by_tag,
        "score_stats": {
            "hits": {
                "score": _summarize_numbers(hit_scores),
                "trgm_sim": _summarize_numbers(hit_trgm),
                "vec_dist": _summarize_numbers(hit_vec),
            },
            "misses": {
                "score": _summarize_numbers(miss_scores),
                "trgm_sim": _summarize_numbers(miss_trgm),
                "vec_dist": _summarize_numbers(miss_vec),
            },
        },
    }


@dataclass
class UnknownProbeResult:
    query: str
    top_name: str | None
    score: float
    trgm_sim: float
    vec_dist: float | None
    candidates: list[Mapping[str, Any]] = field(default_factory=list)


def suggest_hybrid_thresholds(
    hybrid_metrics: Mapping[str, Any],
    unknown_probes: Sequence[UnknownProbeResult] = (),
) -> dict[str, Any]:
    """Đề xuất ngưỡng T1, T2 và ngưỡng vec_dist thực tế từ phân bố đo được."""
    hit_stats = hybrid_metrics.get("score_stats", {}).get("hits", {})
    miss_stats = hybrid_metrics.get("score_stats", {}).get("misses", {})

    hit_score_p10 = (hit_stats.get("score") or {}).get("p10")
    hit_vec_p90 = (hit_stats.get("vec_dist") or {}).get("p90")
    hit_vec_max = (hit_stats.get("vec_dist") or {}).get("max")
    miss_score_p50 = (miss_stats.get("score") or {}).get("p50")

    unknown_vec_min = (
        min(p.vec_dist for p in unknown_probes if p.vec_dist is not None)
        if any(p.vec_dist is not None for p in unknown_probes)
        else None
    )
    unknown_score_max = (
        max(p.score for p in unknown_probes) if unknown_probes else None
    )

    # Đề xuất T1 (tự chọn) dựa trên phân vị 10 của các hit và phân tách với unknown/miss
    t1 = 0.025
    if hit_score_p10 is not None:
        t1 = round(max(0.019, min(0.032, hit_score_p10)), 4)

    # Đề xuất T2 (khớp mờ tối thiểu trên RRF)
    t2 = 0.015
    if hit_score_p10 is not None:
        t2 = round(min(t1 - 0.003, 0.016), 4)

    # Đề xuất ngưỡng vec_dist để phân biệt semantic match thật vs món lạ chưa có trong DB
    vec_dist_auto = 0.24
    vec_dist_fuzzy = 0.36
    if hit_vec_p90 is not None and unknown_vec_min is not None:
        midpoint = (hit_vec_p90 + unknown_vec_min) / 2.0
        vec_dist_auto = round(min(hit_vec_p90, midpoint - 0.02), 3)
        vec_dist_fuzzy = round(max(vec_dist_auto + 0.04, min(unknown_vec_min - 0.01, midpoint + 0.04)), 3)
    elif hit_vec_p90 is not None:
        vec_dist_auto = round(min(0.28, hit_vec_p90), 3)
        vec_dist_fuzzy = round(min(0.40, (hit_vec_max or hit_vec_p90) + 0.04), 3)

    return {
        "T1": t1,
        "T2": t2,
        "vec_dist_auto": vec_dist_auto,
        "vec_dist_fuzzy": vec_dist_fuzzy,
        "observed": {
            "hit_score_p10": hit_score_p10,
            "hit_vec_p90": hit_vec_p90,
            "hit_vec_max": hit_vec_max,
            "miss_score_p50": miss_score_p50,
            "unknown_vec_min": round(unknown_vec_min, 5) if unknown_vec_min is not None else None,
            "unknown_score_max": round(unknown_score_max, 5) if unknown_score_max is not None else None,
        },
    }


# Giá tham khảo USD / 1M tokens (Gemini Flash-Lite & Flash)
FLASH_LITE_INPUT_USD_PER_1M = 0.075
FLASH_LITE_OUTPUT_USD_PER_1M = 0.30
FLASH_HARD_INPUT_USD_PER_1M = 0.15
FLASH_HARD_OUTPUT_USD_PER_1M = 0.60
VND_PER_USD = 25500.0


def estimate_call_cost_usd(
    model: str,
    prompt_tokens: int | None,
    output_tokens: int | None,
) -> float:
    """Ước tính chi phí USD cho 1 lần gọi /parse dựa trên token ghi trong ai_calls."""
    in_tok = max(0, int(prompt_tokens or 0))
    out_tok = max(0, int(output_tokens or 0))
    is_lite = "lite" in (model or "").lower()
    in_rate = FLASH_LITE_INPUT_USD_PER_1M if is_lite else FLASH_HARD_INPUT_USD_PER_1M
    out_rate = FLASH_LITE_OUTPUT_USD_PER_1M if is_lite else FLASH_HARD_OUTPUT_USD_PER_1M
    return (in_tok * in_rate + out_tok * out_rate) / 1_000_000.0


@dataclass(frozen=True)
class ParseEvalItem:
    id: str
    input_kind: str  # 'text' | 'audio' | 'image_label' | 'image_receipt'
    input_label: str
    expected_intent: str
    expected_items: tuple[Mapping[str, Any], ...]
    tags: tuple[str, ...]
    actual_intent: str
    actual_transcript: str | None
    actual_items: tuple[Mapping[str, Any], ...]
    model: str
    escalated: bool
    latency_llm_ms: float
    latency_embed_ms: float
    latency_match_ms: float
    latency_total_ms: float
    prompt_tokens: int | None = None
    output_tokens: int | None = None
    expected_label: Mapping[str, Any] | None = None
    actual_label: Mapping[str, Any] | None = None
    expected_store: str | None = None
    actual_store: str | None = None


def _label_to_per_100g(label: Mapping[str, Any]) -> dict[str, float] | None:
    """Quy đổi bản ghi nhãn về /100g để so sánh công bằng kể cả khi khác basis."""
    basis = str(label.get("basis") or "")
    try:
        kcal = float(label["kcal"])
        protein_g = float(label["protein_g"])
        carb_g = float(label["carb_g"])
        fat_g = float(label["fat_g"])
    except (KeyError, TypeError, ValueError):
        return None

    if basis == "per_100g":
        return {
            "kcal": kcal,
            "protein_g": protein_g,
            "carb_g": carb_g,
            "fat_g": fat_g,
        }
    if basis == "per_serving":
        serving_g = label.get("serving_size_g")
        if serving_g is None:
            return None
        try:
            sg = float(serving_g)
        except (TypeError, ValueError):
            return None
        if sg <= 0:
            return None
        ratio = 100.0 / sg
        return {
            "kcal": kcal * ratio,
            "protein_g": protein_g * ratio,
            "carb_g": carb_g * ratio,
            "fat_g": fat_g * ratio,
        }
    return None


def _name_similarity(cand_norm: str, exp_norm: str) -> float:
    if not cand_norm or not exp_norm:
        return 0.0
    if cand_norm == exp_norm:
        return 1.0
    if exp_norm in cand_norm or cand_norm in exp_norm:
        return 0.85
    cand_tokens = set(cand_norm.split())
    exp_tokens = set(exp_norm.split())
    if exp_tokens and cand_tokens:
        return len(exp_tokens & cand_tokens) / len(exp_tokens | cand_tokens)
    return 0.0


def _item_match_similarity(
    pred_item: Mapping[str, Any],
    exp_item: Mapping[str, Any],
) -> float:
    """Chấm điểm khớp giữa 1 món dự đoán và 1 món kỳ vọng (0..1)."""
    exp_names: list[str] = []
    if exp_item.get("food_name"):
        exp_names.append(vn_norm(str(exp_item["food_name"])))
    if exp_item.get("raw_label"):
        raw_norm = vn_norm(str(exp_item["raw_label"]))
        if raw_norm and raw_norm not in exp_names:
            exp_names.append(raw_norm)
    if not exp_names:
        return 0.0

    pred_candidates: list[str] = []
    match_obj = pred_item.get("match") or {}
    cands = match_obj.get("candidates") or []
    selected_id = match_obj.get("food_id")
    if selected_id and cands:
        for c in cands:
            if c.get("food_id") == selected_id and c.get("name_vi"):
                pred_candidates.append(vn_norm(str(c["name_vi"])))
    if pred_item.get("raw_name"):
        pred_candidates.append(vn_norm(str(pred_item["raw_name"])))

    best = 0.0
    for exp_name in exp_names:
        for cand_norm in pred_candidates:
            sim = _name_similarity(cand_norm, exp_name)
            if sim == 1.0:
                return 1.0
            best = max(best, sim)
    return best


def _item_db_top1_hit(
    pred_item: Mapping[str, Any],
    exp_item: Mapping[str, Any],
) -> bool:
    """Kiểm tra ứng viên hạng #1 (match.food_id) có khớp thực phẩm kỳ vọng trong DB hay không."""
    match_obj = pred_item.get("match") or {}
    selected_id = match_obj.get("food_id")
    if not selected_id:
        return False

    exp_food_id = exp_item.get("expected_food_id")
    if exp_food_id:
        return str(selected_id) == str(exp_food_id)

    exp_name = vn_norm(str(exp_item.get("food_name", "")))
    if not exp_name:
        return False

    cands = match_obj.get("candidates") or []
    selected_name = ""
    for c in cands:
        if c.get("food_id") == selected_id and c.get("name_vi"):
            selected_name = vn_norm(str(c["name_vi"]))
            break
    if not selected_name:
        return False
    return _name_similarity(selected_name, exp_name) >= 0.5


def _pair_parse_items(
    pred_items: Sequence[Mapping[str, Any]],
    exp_items: Sequence[Mapping[str, Any]],
) -> list[tuple[Mapping[str, Any], Mapping[str, Any]]]:
    """Ghép cặp greedy 1-1 giữa danh sách món dự đoán và kỳ vọng (ngưỡng >= 0.5)."""
    scored: list[tuple[float, int, int]] = []
    for pi, p in enumerate(pred_items):
        for ei, e in enumerate(exp_items):
            sim = _item_match_similarity(p, e)
            if sim >= 0.5:
                scored.append((sim, pi, ei))

    scored.sort(key=lambda x: x[0], reverse=True)
    used_p: set[int] = set()
    used_e: set[int] = set()
    pairs: list[tuple[Mapping[str, Any], Mapping[str, Any]]] = []
    for _, pi, ei in scored:
        if pi in used_p or ei in used_e:
            continue
        used_p.add(pi)
        used_e.add(ei)
        pairs.append((pred_items[pi], exp_items[ei]))
    return pairs


def compute_parse_metrics(records: Sequence[ParseEvalItem]) -> dict[str, Any]:
    """Tính Intent Accuracy, Item F1, Gram MAE (%), State Accuracy, Latency p50/p95 và chi phí."""
    total = len(records)
    if total == 0:
        return {
            "total": 0,
            "intent_accuracy": 0.0,
            "item_precision": 0.0,
            "item_recall": 0.0,
            "item_f1": 0.0,
            "gram_mae_pct": 0.0,
            "state_accuracy": 0.0,
            "flag_accuracy": None,
            "label_metrics": None,
            "receipt_metrics": None,
            "escalated_count": 0,
            "latency_ms": {
                "llm": {"p50": 0.0, "p95": 0.0},
                "embed": {"p50": 0.0, "p95": 0.0},
                "match": {"p50": 0.0, "p95": 0.0},
                "total": {"p50": 0.0, "p95": 0.0},
            },
            "cost": {
                "mean_usd": 0.0,
                "total_usd": 0.0,
                "mean_vnd": 0.0,
            },
            "per_sample": [],
        }

    intent_hits = 0
    tp = 0
    total_pred = 0
    total_exp = 0

    gram_errs_pct: list[float] = []
    state_hits = 0
    state_total = 0
    flag_hits = 0
    flag_total = 0
    escalated_count = 0

    label_total = 0
    label_extracted = 0
    label_basis_hits = 0
    label_serving_errs_pct: list[float] = []
    label_kcal_errs_abs: list[float] = []
    label_kcal_errs_pct: list[float] = []
    label_protein_errs_g: list[float] = []
    label_carb_errs_g: list[float] = []
    label_fat_errs_g: list[float] = []

    receipt_total = 0
    receipt_store_total = 0
    receipt_store_hits = 0
    receipt_match_top1_hits = 0
    receipt_match_top1_total = 0

    lat_llm: list[float] = []
    lat_embed: list[float] = []
    lat_match: list[float] = []
    lat_total: list[float] = []
    costs_usd: list[float] = []
    per_sample: list[dict[str, Any]] = []

    for rec in records:
        intent_ok = rec.actual_intent == rec.expected_intent
        if intent_ok:
            intent_hits += 1
        if rec.escalated:
            escalated_count += 1

        lat_llm.append(float(rec.latency_llm_ms))
        lat_embed.append(float(rec.latency_embed_ms))
        lat_match.append(float(rec.latency_match_ms))
        lat_total.append(float(rec.latency_total_ms))
        call_cost = estimate_call_cost_usd(rec.model, rec.prompt_tokens, rec.output_tokens)
        costs_usd.append(call_cost)

        pairs = _pair_parse_items(rec.actual_items, rec.expected_items)
        s_tp = len(pairs)
        s_pred = len(rec.actual_items)
        s_exp = len(rec.expected_items)
        tp += s_tp
        total_pred += s_pred
        total_exp += s_exp

        sample_gram_errs: list[float] = []
        sample_state_ok = 0
        sample_match_top1_hits = 0
        for p_item, e_item in pairs:
            exp_g = float(e_item.get("grams", 0))
            pred_g = float(p_item.get("grams", 0))
            if exp_g > 0:
                err_pct = abs(pred_g - exp_g) / exp_g * 100.0
                gram_errs_pct.append(err_pct)
                sample_gram_errs.append(err_pct)

            if e_item.get("state"):
                state_total += 1
                if p_item.get("state") == e_item.get("state"):
                    state_hits += 1
                    sample_state_ok += 1

            exp_flag = e_item.get("expect_flag")
            if exp_flag:
                flag_total += 1
                if exp_flag in (p_item.get("flags") or []):
                    flag_hits += 1

            if _item_db_top1_hit(p_item, e_item):
                sample_match_top1_hits += 1

        s_prec = s_tp / s_pred if s_pred > 0 else 0.0
        s_rec = s_tp / s_exp if s_exp > 0 else 0.0
        s_f1 = (2 * s_prec * s_rec / (s_prec + s_rec)) if (s_prec + s_rec) > 0 else 0.0

        sample_row: dict[str, Any] = {
            "id": rec.id,
            "input_kind": rec.input_kind,
            "input_label": rec.input_label,
            "transcript": rec.actual_transcript,
            "intent_ok": intent_ok,
            "item_f1": round(s_f1, 4),
            "matched": f"{s_tp}/{s_exp}",
            "gram_mae_pct": round(sum(sample_gram_errs) / len(sample_gram_errs), 1)
            if sample_gram_errs
            else 0.0,
            "state_ok": f"{sample_state_ok}/{s_tp}",
            "latency_total_ms": round(rec.latency_total_ms, 0),
            "latency_llm_ms": round(rec.latency_llm_ms, 0),
            "cost_usd": call_cost,
        }

        is_receipt_rec = (
            rec.input_kind == "image_receipt" or rec.expected_store is not None
        )
        if is_receipt_rec:
            receipt_total += 1
            receipt_match_top1_hits += sample_match_top1_hits
            receipt_match_top1_total += s_exp
            store_ok: bool | None = None
            if rec.expected_store is not None:
                receipt_store_total += 1
                store_ok = (rec.actual_store or "") == rec.expected_store
                if store_ok:
                    receipt_store_hits += 1
            sample_row["expected_store"] = rec.expected_store
            sample_row["actual_store"] = rec.actual_store
            sample_row["store_ok"] = store_ok
            sample_row["match_top1"] = f"{sample_match_top1_hits}/{s_exp}"
            sample_row["match_top1_rate"] = (
                round(sample_match_top1_hits / s_exp, 4) if s_exp > 0 else 0.0
            )

        if rec.expected_label is not None:
            label_total += 1
            exp_lbl = rec.expected_label
            act_lbl = rec.actual_label
            basis_ok = False
            kcal_err_abs: float | None = None
            kcal_err_pct: float | None = None
            protein_err_g: float | None = None
            carb_err_g: float | None = None
            fat_err_g: float | None = None

            if act_lbl is not None:
                label_extracted += 1
                basis_ok = str(act_lbl.get("basis", "")) == str(exp_lbl.get("basis", ""))
                if basis_ok:
                    label_basis_hits += 1

                exp_sg = exp_lbl.get("serving_size_g")
                act_sg = act_lbl.get("serving_size_g")
                if exp_sg is not None and float(exp_sg) > 0 and act_sg is not None:
                    sg_err = abs(float(act_sg) - float(exp_sg)) / float(exp_sg) * 100.0
                    label_serving_errs_pct.append(sg_err)

                # So sánh trực tiếp nếu cùng basis; nếu khác basis thì quy chuẩn /100g để đo độ chính xác số đọc
                if basis_ok:
                    cmp_exp = {
                        "kcal": float(exp_lbl.get("kcal", 0.0)),
                        "protein_g": float(exp_lbl.get("protein_g", 0.0)),
                        "carb_g": float(exp_lbl.get("carb_g", 0.0)),
                        "fat_g": float(exp_lbl.get("fat_g", 0.0)),
                    }
                    cmp_act = {
                        "kcal": float(act_lbl.get("kcal", 0.0)),
                        "protein_g": float(act_lbl.get("protein_g", 0.0)),
                        "carb_g": float(act_lbl.get("carb_g", 0.0)),
                        "fat_g": float(act_lbl.get("fat_g", 0.0)),
                    }
                else:
                    cmp_exp = _label_to_per_100g(exp_lbl)
                    cmp_act = _label_to_per_100g(act_lbl)

                if cmp_exp is not None and cmp_act is not None:
                    kcal_err_abs = abs(cmp_act["kcal"] - cmp_exp["kcal"])
                    kcal_err_pct = (
                        (kcal_err_abs / cmp_exp["kcal"] * 100.0)
                        if cmp_exp["kcal"] > 0
                        else (0.0 if kcal_err_abs == 0 else 100.0)
                    )
                    protein_err_g = abs(cmp_act["protein_g"] - cmp_exp["protein_g"])
                    carb_err_g = abs(cmp_act["carb_g"] - cmp_exp["carb_g"])
                    fat_err_g = abs(cmp_act["fat_g"] - cmp_exp["fat_g"])

                    label_kcal_errs_abs.append(kcal_err_abs)
                    label_kcal_errs_pct.append(kcal_err_pct)
                    label_protein_errs_g.append(protein_err_g)
                    label_carb_errs_g.append(carb_err_g)
                    label_fat_errs_g.append(fat_err_g)

            sample_row["label_extracted"] = act_lbl is not None
            sample_row["basis_ok"] = basis_ok
            sample_row["expected_basis"] = exp_lbl.get("basis")
            sample_row["actual_basis"] = act_lbl.get("basis") if act_lbl else None
            sample_row["kcal_err_abs"] = (
                round(kcal_err_abs, 1) if kcal_err_abs is not None else None
            )
            sample_row["kcal_err_pct"] = (
                round(kcal_err_pct, 1) if kcal_err_pct is not None else None
            )
            sample_row["protein_err_g"] = (
                round(protein_err_g, 2) if protein_err_g is not None else None
            )
            sample_row["carb_err_g"] = (
                round(carb_err_g, 2) if carb_err_g is not None else None
            )
            sample_row["fat_err_g"] = (
                round(fat_err_g, 2) if fat_err_g is not None else None
            )

        per_sample.append(sample_row)

    label_metrics: dict[str, Any] | None = None
    if label_total > 0:
        all_macro_errs = label_protein_errs_g + label_carb_errs_g + label_fat_errs_g
        label_metrics = {
            "total": label_total,
            "extracted_count": label_extracted,
            "basis_hits": label_basis_hits,
            "basis_accuracy": round(label_basis_hits / label_total, 4),
            "serving_size_mae_pct": round(
                sum(label_serving_errs_pct) / len(label_serving_errs_pct), 2
            )
            if label_serving_errs_pct
            else None,
            "kcal_mae_abs": round(sum(label_kcal_errs_abs) / len(label_kcal_errs_abs), 2)
            if label_kcal_errs_abs
            else None,
            "kcal_mae_pct": round(sum(label_kcal_errs_pct) / len(label_kcal_errs_pct), 2)
            if label_kcal_errs_pct
            else None,
            "protein_mae_g": round(
                sum(label_protein_errs_g) / len(label_protein_errs_g), 2
            )
            if label_protein_errs_g
            else None,
            "carb_mae_g": round(sum(label_carb_errs_g) / len(label_carb_errs_g), 2)
            if label_carb_errs_g
            else None,
            "fat_mae_g": round(sum(label_fat_errs_g) / len(label_fat_errs_g), 2)
            if label_fat_errs_g
            else None,
            "macro_mae_g": round(sum(all_macro_errs) / len(all_macro_errs), 2)
            if all_macro_errs
            else None,
        }

    receipt_metrics: dict[str, Any] | None = None
    if receipt_total > 0:
        receipt_metrics = {
            "total": receipt_total,
            "store_total": receipt_store_total,
            "store_hits": receipt_store_hits,
            "store_accuracy": round(receipt_store_hits / receipt_store_total, 4)
            if receipt_store_total > 0
            else None,
            "match_top1_hits": receipt_match_top1_hits,
            "match_top1_total": receipt_match_top1_total,
            "match_top1_accuracy": round(
                receipt_match_top1_hits / receipt_match_top1_total, 4
            )
            if receipt_match_top1_total > 0
            else 0.0,
        }

    precision = tp / total_pred if total_pred > 0 else 0.0
    recall = tp / total_exp if total_exp > 0 else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    mean_cost = sum(costs_usd) / total

    return {
        "total": total,
        "intent_hits": intent_hits,
        "intent_accuracy": round(intent_hits / total, 4),
        "item_precision": round(precision, 4),
        "item_recall": round(recall, 4),
        "item_f1": round(f1, 4),
        "tp": tp,
        "total_pred_items": total_pred,
        "total_exp_items": total_exp,
        "gram_mae_pct": round(sum(gram_errs_pct) / len(gram_errs_pct), 2)
        if gram_errs_pct
        else 0.0,
        "state_accuracy": round(state_hits / state_total, 4) if state_total > 0 else 0.0,
        "flag_accuracy": round(flag_hits / flag_total, 4) if flag_total > 0 else None,
        "label_metrics": label_metrics,
        "receipt_metrics": receipt_metrics,
        "escalated_count": escalated_count,
        "latency_ms": {
            "llm": {
                "p50": round(percentile(lat_llm, 50), 1),
                "p95": round(percentile(lat_llm, 95), 1),
            },
            "embed": {
                "p50": round(percentile(lat_embed, 50), 1),
                "p95": round(percentile(lat_embed, 95), 1),
            },
            "match": {
                "p50": round(percentile(lat_match, 50), 1),
                "p95": round(percentile(lat_match, 95), 1),
            },
            "total": {
                "p50": round(percentile(lat_total, 50), 1),
                "p95": round(percentile(lat_total, 95), 1),
            },
        },
        "cost": {
            "mean_usd": round(mean_cost, 6),
            "total_usd": round(sum(costs_usd), 6),
            "mean_vnd": round(mean_cost * VND_PER_USD, 2),
        },
        "per_sample": per_sample,
    }
