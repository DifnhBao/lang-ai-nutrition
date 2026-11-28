"""Các hàm tính chỉ số đánh giá thuần (pure Python) cho bộ eval của LẠNG."""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any, Mapping, Sequence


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
