"""Unit test thuần cho các hàm tổng hợp telemetry trong eval/summarize_v1.py."""

from __future__ import annotations

import unittest

from eval.summarize_v1 import (
    aggregate_ai_calls,
    aggregate_eval_samples,
    aggregate_meal_logs,
    extract_markdown_section,
)


class SummarizeV1Tests(unittest.TestCase):
    def test_aggregate_ai_calls_splits_by_input_kind(self) -> None:
        rows = [
            {
                "input_kind": "text",
                "model": "gemini-2.5-flash-lite",
                "escalated": False,
                "success": True,
                "prompt_tokens": 1000,
                "output_tokens": 200,
                "latency_llm_ms": 800,
                "latency_total_ms": 1200,
            },
            {
                "input_kind": "audio",
                "model": "gemini-2.5-flash-lite",
                "escalated": False,
                "success": True,
                "prompt_tokens": 1500,
                "output_tokens": 250,
                "latency_llm_ms": 1400,
                "latency_total_ms": 1900,
            },
            {
                "input_kind": "image_receipt",
                "model": "gemini-2.5-flash",
                "escalated": True,
                "success": True,
                "prompt_tokens": 2000,
                "output_tokens": 400,
                "latency_llm_ms": 3100,
                "latency_total_ms": 3600,
            },
            {
                "input_kind": "text",
                "model": "gemini-2.5-flash-lite",
                "escalated": False,
                "success": False,
                "prompt_tokens": 500,
                "output_tokens": 0,
                "latency_llm_ms": 400,
                "latency_total_ms": 600,
            },
        ]
        stats = aggregate_ai_calls(rows)
        self.assertEqual(stats["total_calls"], 4)
        self.assertEqual(stats["success_count"], 3)
        self.assertAlmostEqual(stats["success_rate"], 0.75)
        self.assertEqual(stats["escalated_count"], 1)
        self.assertAlmostEqual(stats["escalated_rate"], 0.25)
        self.assertEqual(stats["total_prompt_tokens"], 5000)
        self.assertEqual(stats["total_output_tokens"], 850)
        self.assertIn("text", stats["by_input_kind"])
        self.assertIn("audio", stats["by_input_kind"])
        self.assertIn("image", stats["by_input_kind"])
        self.assertEqual(stats["by_input_kind"]["image"]["count"], 1)

    def test_aggregate_meal_logs_no_edit_rate(self) -> None:
        rows = [
            {"input_kind": "text", "was_edited": False},
            {"input_kind": "audio", "was_edited": True},
            {"input_kind": "quick_repeat", "was_edited": False},
            {"input_kind": "pot", "was_edited": False},
        ]
        stats = aggregate_meal_logs(rows)
        self.assertEqual(stats["total_meals"], 4)
        self.assertEqual(stats["unedited_meals"], 3)
        self.assertAlmostEqual(stats["no_edit_rate"], 0.75)
        self.assertEqual(stats["ai_meals"], 2)
        self.assertAlmostEqual(stats["ai_no_edit_rate"], 0.5)

    def test_aggregate_eval_samples(self) -> None:
        rows = [
            {"sample_kind": "image_label", "storage_path": "u/a.jpg"},
            {"sample_kind": "text", "storage_path": None},
        ]
        stats = aggregate_eval_samples(rows)
        self.assertEqual(stats["total"], 2)
        self.assertEqual(stats["with_media"], 1)
        self.assertEqual(stats["by_kind"]["image_label"], 1)
        self.assertEqual(stats["by_kind"]["text"], 1)
        self.assertEqual(stats["by_kind"]["audio"], 0)

    def test_extract_markdown_section(self) -> None:
        md = "# Title\n\n## 1. Overview\n\nHello\nWorld\n\n## 2. Next\n\nBody\n"
        self.assertEqual(extract_markdown_section(md, "## 1."), "Hello\nWorld")


if __name__ == "__main__":
    unittest.main()
