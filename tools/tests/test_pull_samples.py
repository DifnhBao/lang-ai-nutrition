"""Unit test thuần cho logic chuẩn hóa và lọc trùng của eval/pull_samples.py."""

from __future__ import annotations

import unittest

from eval.pull_samples import (
    build_local_media_relpath,
    count_by_sample_kind,
    merge_pulled_samples,
    normalize_eval_sample,
)


class PullSamplesTests(unittest.TestCase):
    def test_build_local_media_relpath_preserves_ext(self) -> None:
        rel = build_local_media_relpath(
            sample_id="12345678-abcd-ef00-1111-222233334444",
            sample_kind="audio",
            storage_path="user-uuid/file-uuid.m4a",
        )
        self.assertEqual(
            rel,
            "pulled_media/audio_12345678-abcd-ef00-1111-222233334444.m4a",
        )

    def test_normalize_text_meal_sample(self) -> None:
        row = {
            "id": "aaaaaaaa-1111-2222-3333-444444444444",
            "sample_kind": "text",
            "input_text": "2 bát cơm với 2 lạng ức gà luộc",
            "storage_path": None,
            "raw_ai_output": {"intent": "meal"},
            "expected": {
                "intent": "meal",
                "transcript": "2 bát cơm với 2 lạng ức gà luộc",
                "items": [
                    {
                        "food_id": "food-1",
                        "display_name": "Cơm trắng",
                        "state": "cooked",
                        "grams": 360,
                        "flags": [],
                    },
                    {
                        "food_id": "food-2",
                        "display_name": "Ức gà luộc",
                        "state": "cooked",
                        "grams": 200,
                        "flags": [],
                    },
                ],
                "was_edited": True,
            },
            "notes": "user_edited",
            "created_at": "2026-12-01T10:00:00Z",
        }
        norm = normalize_eval_sample(row)
        self.assertEqual(norm["id"], "pulled_aaaaaaaa")
        self.assertEqual(norm["eval_sample_id"], row["id"])
        self.assertEqual(norm["sample_kind"], "text")
        self.assertEqual(norm["expected_intent"], "meal")
        self.assertEqual(norm["text"], "2 bát cơm với 2 lạng ức gà luộc")
        self.assertEqual(len(norm["expected_items"]), 2)
        self.assertEqual(norm["expected_items"][0]["food_name"], "Cơm trắng")
        self.assertEqual(norm["expected_items"][0]["expected_food_id"], "food-1")
        self.assertIn("user_edited", norm["tags"])

    def test_normalize_audio_and_cook_ingredients(self) -> None:
        row = {
            "id": "bbbbbbbb-1111-2222-3333-444444444444",
            "sample_kind": "audio",
            "input_text": "kho 1 cân ba rọi với 6 hột vịt",
            "storage_path": "uid/abc.m4a",
            "raw_ai_output": {"intent": "cook"},
            "expected": {
                "intent": "cook",
                "ingredients": [
                    {
                        "food_id": "f-pork",
                        "display_name": "Thịt ba chỉ",
                        "raw_grams": 1000,
                        "is_oil_suggestion": False,
                    },
                    {
                        "food_id": "f-oil",
                        "display_name": "Dầu ăn thực vật",
                        "raw_grams": 10,
                        "is_oil_suggestion": True,
                    },
                ],
            },
            "notes": "offline_outbox,user_edited",
        }
        norm = normalize_eval_sample(row, local_media_relpath="pulled_media/audio_bbbbbbbb.m4a")
        self.assertEqual(norm["audio_path"], "pulled_media/audio_bbbbbbbb.m4a")
        self.assertEqual(norm["expected_intent"], "cook")
        self.assertEqual(norm["expected_items"][1]["expect_flag"], "oil_suggestion")
        self.assertEqual(norm["expected_items"][0]["state"], "raw")
        self.assertIn("offline_outbox", norm["tags"])

    def test_normalize_image_label_and_receipt(self) -> None:
        label_row = {
            "id": "cccccccc-1111-2222-3333-444444444444",
            "sample_kind": "image_label",
            "storage_path": "uid/lbl.jpg",
            "expected": {
                "intent": "label",
                "product_name": "Whey Gold",
                "brand": "ON",
                "basis": "per_serving",
                "serving_size_g": 30.4,
                "kcal": 120,
                "protein_g": 24,
                "carb_g": 3,
                "fat_g": 1.5,
            },
        }
        norm_lbl = normalize_eval_sample(label_row, local_media_relpath="pulled_media/image_label_cc.jpg")
        self.assertEqual(norm_lbl["hint"], "label")
        self.assertEqual(norm_lbl["expected_label"]["protein_g"], 24.0)
        self.assertEqual(norm_lbl["expected_label"]["basis"], "per_serving")

        receipt_row = {
            "id": "dddddddd-1111-2222-3333-444444444444",
            "sample_kind": "image_receipt",
            "storage_path": "uid/rec.jpg",
            "expected": {
                "intent": "purchase",
                "store": "bhx",
                "items": [
                    {
                        "raw_label": "UC GA PHI LE",
                        "food_id": "f-chicken",
                        "name_vi": "Ức gà phi lê",
                        "grams": 500,
                    }
                ],
            },
        }
        norm_rec = normalize_eval_sample(receipt_row, local_media_relpath="pulled_media/image_receipt_dd.jpg")
        self.assertEqual(norm_rec["hint"], "receipt")
        self.assertEqual(norm_rec["expected_store"], "bhx")
        self.assertEqual(norm_rec["expected_items"][0]["raw_label"], "UC GA PHI LE")
        self.assertEqual(norm_rec["expected_items"][0]["food_name"], "Ức gà phi lê")

    def test_merge_deduplicates_by_eval_sample_id(self) -> None:
        existing = [
            {"id": "pulled_1", "eval_sample_id": "id-1", "sample_kind": "text"},
            {"id": "pulled_2", "eval_sample_id": "id-2", "sample_kind": "audio"},
        ]
        incoming = [
            {"id": "pulled_2", "eval_sample_id": "id-2", "sample_kind": "audio"},
            {"id": "pulled_3", "eval_sample_id": "id-3", "sample_kind": "image_label"},
            {"id": "pulled_3_dup", "eval_sample_id": "id-3", "sample_kind": "image_label"},
        ]
        merged, added, skipped = merge_pulled_samples(existing, incoming)
        self.assertEqual(len(merged), 3)
        self.assertEqual(added, 1)
        self.assertEqual(skipped, 2)
        counts = count_by_sample_kind(merged)
        self.assertEqual(counts["text"], 1)
        self.assertEqual(counts["audio"], 1)
        self.assertEqual(counts["image_label"], 1)
        self.assertEqual(counts["image_receipt"], 0)


if __name__ == "__main__":
    unittest.main()
