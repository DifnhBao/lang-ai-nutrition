"""Unit test cục bộ cho dữ liệu CSV và hàm tiện ích của tools/ingest."""

from __future__ import annotations

import math
import unittest

from ingest.common import (
    DATA_DIR,
    build_embedding_text,
    deterministic_food_id,
    l2_normalize,
    vn_norm,
)
from ingest.seed_db import load_foods_csv, load_portion_units_csv


class TestIngestTools(unittest.TestCase):
    def test_vn_norm_handles_d_and_accents(self) -> None:
        self.assertEqual(vn_norm("Đùi gà có xương"), "dui ga co xuong")
        self.assertEqual(vn_norm("Đậu phụ   trắng"), "dau phu trang")
        self.assertEqual(vn_norm("Đường trắng"), "duong trang")

    def test_deterministic_food_id(self) -> None:
        id1 = deterministic_food_id("Thịt ba chỉ", "raw")
        id2 = deterministic_food_id("thịt ba chỉ", "raw")
        id3 = deterministic_food_id("Thịt ba chỉ", "cooked")
        self.assertEqual(id1, id2)
        self.assertNotEqual(id1, id3)

    def test_l2_normalize(self) -> None:
        vec = l2_normalize([3.0, 4.0, 0.0])
        self.assertAlmostEqual(vec[0], 0.6, places=6)
        self.assertAlmostEqual(vec[1], 0.8, places=6)
        norm = math.sqrt(sum(v * v for v in vec))
        self.assertAlmostEqual(norm, 1.0, places=6)

    def test_build_embedding_text(self) -> None:
        text = build_embedding_text("Thịt ba chỉ", "raw", ["Thịt ba chỉ", "ba rọi", "BA RỌI"])
        self.assertEqual(text, "Thịt ba chỉ (raw). Tên gọi khác: ba rọi")

    def test_foods_and_units_csv_valid(self) -> None:
        foods, aliases, food_map = load_foods_csv(DATA_DIR / "foods_v1.csv")
        units = load_portion_units_csv(DATA_DIR / "portion_units_v1.csv", food_map)

        # Chiến lược cuốn chiếu v1: 60-300 thực phẩm (M1 khởi tạo 80, M6 bồi đắp nhóm rau củ)
        self.assertGreaterEqual(len(foods), 60)
        self.assertLessEqual(len(foods), 300)
        self.assertGreater(len(aliases), len(foods))
        self.assertGreater(len(units), 40)

        # Kiểm tra các từ địa phương & viết tắt hóa đơn quan trọng có mặt trong aliases
        alias_norms = {vn_norm(a["alias"]) for a in aliases}
        for required in [
            "ba roi",
            "hot vit",
            "dau hu",
            "dua leo",
            "bot ngot",
            "xa lach lolo xanh",
            "dau bap",
            "ngo ri",
            "kho qua",
            "bau sao",
        ]:
            self.assertIn(required, alias_norms)


if __name__ == "__main__":
    unittest.main()
