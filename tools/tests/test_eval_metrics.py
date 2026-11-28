"""Unit tests cho eval/metrics.py."""

from __future__ import annotations

import unittest

from eval.metrics import (
    MatchEvalItem,
    UnknownProbeResult,
    compute_match_metrics,
    percentile,
    suggest_hybrid_thresholds,
)


class TestEvalMetrics(unittest.TestCase):
    def test_percentile_interpolation(self) -> None:
        self.assertEqual(percentile([], 50), 0.0)
        self.assertEqual(percentile([10.0], 50), 10.0)
        self.assertAlmostEqual(percentile([10.0, 20.0, 30.0, 40.0], 50), 25.0)
        self.assertAlmostEqual(percentile([10.0, 20.0, 30.0, 40.0], 95), 38.5)

    def test_compute_match_metrics_top1_recall_mrr(self) -> None:
        items = [
            MatchEvalItem(
                id="q1",
                query="ba rọi",
                state="raw",
                expected_food_id="f1",
                expected_name_vi="Thịt ba chỉ",
                tags=("regional",),
                candidates=(
                    {"food_id": "f1", "score": 0.035, "trgm_sim": 1.0, "vec_dist": 0.15},
                    {"food_id": "f2", "score": 0.015, "trgm_sim": 0.4, "vec_dist": 0.30},
                ),
                latency_ms=40.0,
            ),
            MatchEvalItem(
                id="q2",
                query="ức gà",
                state="raw",
                expected_food_id="f3",
                expected_name_vi="Ức gà phi lê",
                tags=("short",),
                candidates=(
                    {"food_id": "f4", "score": 0.020, "trgm_sim": 0.3, "vec_dist": 0.25},
                    {"food_id": "f3", "score": 0.019, "trgm_sim": 0.2, "vec_dist": 0.26},
                ),
                latency_ms=60.0,
            ),
            MatchEvalItem(
                id="q3",
                query="ổi",
                state="raw",
                expected_food_id="f5",
                expected_name_vi="Ổi",
                tags=("short",),
                candidates=(),
                latency_ms=20.0,
            ),
        ]

        m = compute_match_metrics(items, k=3)
        self.assertEqual(m["total"], 3)
        self.assertEqual(m["top1_hits"], 1)
        self.assertAlmostEqual(m["top1_accuracy"], round(1 / 3, 4))
        self.assertEqual(m["recall_at_k_hits"], 2)
        self.assertAlmostEqual(m["recall_at_k"], round(2 / 3, 4))
        self.assertAlmostEqual(m["mrr"], round((1.0 + 0.5 + 0.0) / 3, 4))
        self.assertEqual(m["empty_results"], 1)
        self.assertAlmostEqual(m["p50_latency_ms"], 40.0)
        self.assertEqual(m["by_tag"]["short"]["empty_results"], 1)
        self.assertEqual(m["by_tag"]["regional"]["top1_accuracy"], 1.0)

        rec = suggest_hybrid_thresholds(
            m,
            [
                UnknownProbeResult(
                    query="thịt đà điểu",
                    top_name="Thịt bò",
                    score=0.0164,
                    trgm_sim=0.0,
                    vec_dist=0.45,
                )
            ],
        )
        self.assertGreater(rec["T1"], rec["T2"])
        self.assertLess(rec["vec_dist_auto"], rec["vec_dist_fuzzy"])


if __name__ == "__main__":
    unittest.main()
