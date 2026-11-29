"""Unit tests cho eval/metrics.py."""

from __future__ import annotations

import unittest

from eval.metrics import (
    MatchEvalItem,
    ParseEvalItem,
    UnknownProbeResult,
    compute_match_metrics,
    compute_parse_metrics,
    estimate_call_cost_usd,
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

    def test_compute_parse_metrics_and_cost(self) -> None:
        rec1 = ParseEvalItem(
            id="p1",
            input_kind="text",
            input_label="2 bát cơm, 2 lạng ức gà luộc",
            expected_intent="meal",
            expected_items=(
                {"food_name": "Cơm trắng", "state": "cooked", "grams": 360},
                {"food_name": "Ức gà luộc", "state": "cooked", "grams": 200},
            ),
            tags=("standard",),
            actual_intent="meal",
            actual_transcript="2 bát cơm, 2 lạng ức gà luộc",
            actual_items=(
                {
                    "raw_name": "cơm trắng",
                    "grams": 360,
                    "state": "cooked",
                    "match": {"food_id": "f1", "candidates": [{"food_id": "f1", "name_vi": "Cơm trắng"}]},
                    "flags": [],
                },
                {
                    "raw_name": "ức gà luộc",
                    "grams": 220,
                    "state": "cooked",
                    "match": {"food_id": "f2", "candidates": [{"food_id": "f2", "name_vi": "Ức gà luộc"}]},
                    "flags": [],
                },
            ),
            model="gemini-3.5-flash-lite",
            escalated=False,
            latency_llm_ms=1100.0,
            latency_embed_ms=300.0,
            latency_match_ms=200.0,
            latency_total_ms=2100.0,
            prompt_tokens=1000,
            output_tokens=200,
        )
        rec2 = ParseEvalItem(
            id="p2",
            input_kind="audio",
            input_label="[audio] pa12.m4a",
            expected_intent="meal",
            expected_items=(
                {"food_name": "thịt đà điểu nướng", "state": "cooked", "grams": 150, "expect_flag": "ai_estimate"},
            ),
            tags=("unknown",),
            actual_intent="meal",
            actual_transcript="ăn 150g thịt đà điểu nướng",
            actual_items=(
                {
                    "raw_name": "thịt đà điểu nướng",
                    "grams": 150,
                    "state": "cooked",
                    "match": {"candidates": []},
                    "flags": ["ai_estimate"],
                },
            ),
            model="gemini-3.5-flash-lite",
            escalated=False,
            latency_llm_ms=1300.0,
            latency_embed_ms=320.0,
            latency_match_ms=180.0,
            latency_total_ms=2300.0,
            prompt_tokens=1200,
            output_tokens=150,
        )

        m = compute_parse_metrics([rec1, rec2])
        self.assertEqual(m["total"], 2)
        self.assertAlmostEqual(m["intent_accuracy"], 1.0)
        self.assertAlmostEqual(m["item_f1"], 1.0)
        # Errors: 0%, 10%, 0% -> mean = 3.33%
        self.assertAlmostEqual(m["gram_mae_pct"], 3.33, places=2)
        self.assertAlmostEqual(m["state_accuracy"], 1.0)
        self.assertAlmostEqual(m["flag_accuracy"], 1.0)
        self.assertAlmostEqual(m["latency_ms"]["total"]["p50"], 2200.0)
        self.assertGreater(m["cost"]["mean_usd"], 0.0)
        self.assertAlmostEqual(
            estimate_call_cost_usd("gemini-3.5-flash-lite", 1_000_000, 1_000_000),
            0.375,
            places=5,
        )

    def test_compute_parse_metrics_image_label(self) -> None:
        rec1 = ParseEvalItem(
            id="pl01",
            input_kind="image_label",
            input_label="[image_label] images/pl01.jpg",
            expected_intent="label",
            expected_items=(),
            tags=("label", "whey"),
            actual_intent="label",
            actual_transcript=None,
            actual_items=(),
            model="gemini-3.5-flash-lite",
            escalated=False,
            latency_llm_ms=1400.0,
            latency_embed_ms=0.0,
            latency_match_ms=0.0,
            latency_total_ms=1650.0,
            prompt_tokens=900,
            output_tokens=120,
            expected_label={
                "product_name": "Whey Gold Standard",
                "basis": "per_serving",
                "serving_size_g": 30,
                "kcal": 120,
                "protein_g": 24,
                "carb_g": 3,
                "fat_g": 1.5,
            },
            actual_label={
                "product_name": "Whey Gold Standard",
                "basis": "per_serving",
                "serving_size_g": 30,
                "kcal": 120,
                "protein_g": 24,
                "carb_g": 3,
                "fat_g": 1.5,
                "confidence": 0.96,
            },
        )
        # Mẫu 2: nhãn 2 cột, expected là per_100g nhưng AI đọc theo per_serving (30g -> quy chuẩn /100g khớp hoàn toàn)
        rec2 = ParseEvalItem(
            id="pl02",
            input_kind="image_label",
            input_label="[image_label] images/pl02.jpg",
            expected_intent="label",
            expected_items=(),
            tags=("label", "dual_column"),
            actual_intent="label",
            actual_transcript=None,
            actual_items=(),
            model="gemini-3.5-flash-lite",
            escalated=False,
            latency_llm_ms=1600.0,
            latency_embed_ms=0.0,
            latency_match_ms=0.0,
            latency_total_ms=1850.0,
            prompt_tokens=950,
            output_tokens=130,
            expected_label={
                "product_name": "Yến mạch",
                "basis": "per_100g",
                "serving_size_g": 50,
                "kcal": 380,
                "protein_g": 12,
                "carb_g": 66,
                "fat_g": 7,
            },
            actual_label={
                "product_name": "Yến mạch",
                "basis": "per_serving",
                "serving_size_g": 50,
                "kcal": 195,  # /100g = 390 -> lệch 10 kcal (2.63%)
                "protein_g": 6,  # /100g = 12 -> lệch 0g
                "carb_g": 34,  # /100g = 68 -> lệch 2g
                "fat_g": 3.5,  # /100g = 7 -> lệch 0g
                "confidence": 0.9,
            },
        )

        m = compute_parse_metrics([rec1, rec2])
        self.assertEqual(m["total"], 2)
        self.assertAlmostEqual(m["intent_accuracy"], 1.0)
        lm = m["label_metrics"]
        self.assertIsNotNone(lm)
        self.assertEqual(lm["total"], 2)
        self.assertEqual(lm["basis_hits"], 1)
        self.assertAlmostEqual(lm["basis_accuracy"], 0.5)
        self.assertAlmostEqual(lm["kcal_mae_abs"], 5.0)
        self.assertAlmostEqual(lm["protein_mae_g"], 0.0)
        self.assertAlmostEqual(lm["carb_mae_g"], 1.0)
        self.assertAlmostEqual(lm["fat_mae_g"], 0.0)
        self.assertAlmostEqual(lm["serving_size_mae_pct"], 0.0)
        self.assertAlmostEqual(m["latency_ms"]["total"]["p50"], 1750.0)


if __name__ == "__main__":
    unittest.main()
