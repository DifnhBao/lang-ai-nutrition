"""Tiện ích dùng chung cho pipeline nạp dữ liệu và sinh embedding của LẠNG."""

from __future__ import annotations

import math
import os
import re
import unicodedata
import uuid
from pathlib import Path
from typing import Sequence

from dotenv import load_dotenv

TOOLS_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = TOOLS_DIR / "data"

# Namespace cố định để sinh UUID v5 tất định -> chạy lại seed_db.py nhiều lần không tạo bản ghi trùng.
FOOD_UUID_NS = uuid.UUID("7f3b9a42-1c8e-4e51-9a2d-8c4f1d2e3a10")
ALIAS_UUID_NS = uuid.UUID("2c8e1d94-6b3a-4f12-8e71-9a5c3b1d4e20")
UNIT_UUID_NS = uuid.UUID("9a1e4c73-5d2b-4a89-b310-6f8e2c4a5d30")


def load_tools_env() -> None:
    """Nạp biến môi trường từ tools/.env (nếu tồn tại)."""
    env_path = TOOLS_DIR / ".env"
    if env_path.exists():
        load_dotenv(env_path, override=False)


def require_env(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value or value.startswith("your-"):
        raise RuntimeError(
            f"Thiếu biến môi trường '{name}'. Hãy kiểm tra lại tools/.env."
        )
    return value


def vn_norm(text: str) -> str:
    """Chuẩn hóa tiếng Việt khớp với public.vn_norm trong Postgres và units.ts."""
    decomposed = unicodedata.normalize("NFD", text)
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    replaced = stripped.replace("đ", "d").replace("Đ", "d").lower()
    return re.sub(r"\s+", " ", replaced).strip()


def deterministic_food_id(name_vi: str, state: str) -> str:
    """Sinh foods.id cố định bằng uuid5 từ (name_norm + state)."""
    key = f"{vn_norm(name_vi)}|{state.strip().lower()}"
    return str(uuid.uuid5(FOOD_UUID_NS, key))


def deterministic_alias_id(
    food_id: str, alias: str, kind: str, store: str | None
) -> str:
    key = f"{food_id}|{vn_norm(alias)}|{kind}|{(store or '').strip().lower()}"
    return str(uuid.uuid5(ALIAS_UUID_NS, key))


def deterministic_unit_id(food_id: str | None, unit_name: str) -> str:
    key = f"{food_id or 'global'}|{vn_norm(unit_name)}"
    return str(uuid.uuid5(UNIT_UUID_NS, key))


def l2_normalize(vector: Sequence[float]) -> list[float]:
    """Chuẩn hóa vector theo chuẩn L2 (bắt buộc sau khi cắt Matryoshka về 768 chiều)."""
    norm = math.sqrt(sum(v * v for v in vector))
    if norm == 0.0:
        raise ValueError("Cannot L2-normalize a zero vector")
    return [v / norm for v in vector]


def format_pgvector(vector: Sequence[float]) -> str:
    """Định dạng danh sách float thành chuỗi pgvector '[0.123,...]'."""
    return "[" + ",".join(f"{v:.8f}" for v in vector) + "]"


def build_embedding_text(name_vi: str, state: str, aliases: Sequence[str]) -> str:
    """Tạo văn bản đầu vào cho model embedding theo đúng ARCHITECTURE.md §3.1."""
    clean_aliases = [a.strip() for a in aliases if a and a.strip() and vn_norm(a) != vn_norm(name_vi)]
    unique_aliases: list[str] = []
    seen: set[str] = set()
    for a in clean_aliases:
        norm = vn_norm(a)
        if norm not in seen:
            seen.add(norm)
            unique_aliases.append(a)

    if unique_aliases:
        return f"{name_vi} ({state}). Tên gọi khác: {', '.join(unique_aliases)}"
    return f"{name_vi} ({state})"
