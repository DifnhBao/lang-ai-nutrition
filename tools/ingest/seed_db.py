r"""Nạp foods, food_aliases và portion_units từ CSV lên Supabase bằng service role.

Chạy từ thư mục tools/:
  .\.venv\Scripts\python -m ingest.seed_db --dry-run
  .\.venv\Scripts\python -m ingest.seed_db
"""

from __future__ import annotations

import argparse
import csv
from pathlib import Path
from typing import Any

import httpx

from ingest.common import (
    DATA_DIR,
    deterministic_alias_id,
    deterministic_food_id,
    deterministic_unit_id,
    load_tools_env,
    require_env,
    vn_norm,
)

VALID_KINDS = {"ingredient", "dish", "packaged"}
VALID_STATES = {"raw", "cooked", "na"}
VALID_SOURCES = {"vn_fct", "usda", "label", "ai_estimate", "user"}


def _opt_float(value: str | None) -> float | None:
    if value is None:
        return None
    s = value.strip()
    return float(s) if s else None


def _opt_str(value: str | None) -> str | None:
    if value is None:
        return None
    s = value.strip()
    return s if s else None


def _split_pipe(value: str | None) -> list[str]:
    if not value:
        return []
    return [part.strip() for part in value.split("|") if part.strip()]


def load_foods_csv(
    csv_path: Path,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[tuple[str, str], str]]:
    """Đọc và kiểm tra tính hợp lệ của foods_v1.csv."""
    foods_raw: list[dict[str, Any]] = []
    foods_other: list[dict[str, Any]] = []
    aliases: list[dict[str, Any]] = []
    food_id_by_key: dict[tuple[str, str], str] = {}
    seen_alias_ids: set[str] = set()

    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        rows = list(reader)

    # Vòng 1: tạo bản đồ (name_norm, state) -> deterministic food_id
    for idx, row in enumerate(rows, start=2):
        name_vi = (row.get("name_vi") or "").strip()
        state = (row.get("state") or "").strip()
        kind = (row.get("kind") or "ingredient").strip()
        source = (row.get("source") or "").strip()

        if not name_vi:
            raise ValueError(f"Dòng {idx}: thiếu name_vi")
        if state not in VALID_STATES:
            raise ValueError(f"Dòng {idx} ({name_vi}): state không hợp lệ '{state}'")
        if kind not in VALID_KINDS:
            raise ValueError(f"Dòng {idx} ({name_vi}): kind không hợp lệ '{kind}'")
        if source not in VALID_SOURCES:
            raise ValueError(f"Dòng {idx} ({name_vi}): source không hợp lệ '{source}'")

        key = (vn_norm(name_vi), state)
        if key in food_id_by_key:
            raise ValueError(f"Dòng {idx}: trùng khóa (name_norm, state) = {key}")
        food_id_by_key[key] = deterministic_food_id(name_vi, state)

    # Vòng 2: dựng payload foods + food_aliases
    for idx, row in enumerate(rows, start=2):
        name_vi = row["name_vi"].strip()
        state = row["state"].strip()
        kind = row["kind"].strip()
        source = row["source"].strip()
        food_id = food_id_by_key[(vn_norm(name_vi), state)]

        kcal = float(row["kcal_per_100g"])
        protein = float(row["protein_per_100g"])
        carb = float(row["carb_per_100g"])
        fat = float(row["fat_per_100g"])
        fiber = _opt_float(row.get("fiber_per_100g")) or 0.0
        edible_ratio = _opt_float(row.get("edible_ratio")) or 1.0
        cooked_yield = _opt_float(row.get("cooked_yield_factor"))
        serving_size_g = _opt_float(row.get("serving_size_g"))
        confidence = _opt_float(row.get("confidence"))
        if confidence is None:
            confidence = 1.0

        if min(kcal, protein, carb, fat, fiber) < 0:
            raise ValueError(f"Dòng {idx} ({name_vi}): chỉ số dinh dưỡng âm")
        if not (0 < edible_ratio <= 1):
            raise ValueError(f"Dòng {idx} ({name_vi}): edible_ratio phải trong (0, 1]")
        if cooked_yield is not None and cooked_yield <= 0:
            raise ValueError(f"Dòng {idx} ({name_vi}): cooked_yield_factor phải > 0")

        raw_food_name = _opt_str(row.get("raw_food_name"))
        raw_food_id: str | None = None
        if raw_food_name:
            raw_key = (vn_norm(raw_food_name), "raw")
            if raw_key not in food_id_by_key:
                raise ValueError(
                    f"Dòng {idx} ({name_vi}): raw_food_name '{raw_food_name}' không tìm thấy dạng raw trong CSV"
                )
            raw_food_id = food_id_by_key[raw_key]

        record: dict[str, Any] = {
            "id": food_id,
            "owner_id": None,
            "name_vi": name_vi,
            "kind": kind,
            "state": state,
            "kcal_per_100g": kcal,
            "protein_per_100g": protein,
            "carb_per_100g": carb,
            "fat_per_100g": fat,
            "fiber_per_100g": fiber,
            "edible_ratio": edible_ratio,
            "cooked_yield_factor": cooked_yield,
            "raw_food_id": raw_food_id,
            "brand": _opt_str(row.get("brand")),
            "serving_size_g": serving_size_g,
            "serving_label": _opt_str(row.get("serving_label")),
            "source": source,
            "source_ref": _opt_str(row.get("source_ref")),
            "confidence": confidence,
            "verified": True,
        }

        if state == "raw":
            foods_raw.append(record)
        else:
            foods_other.append(record)

        def add_alias(alias_text: str, alias_kind: str, store: str | None = None) -> None:
            aid = deterministic_alias_id(food_id, alias_text, alias_kind, store)
            if aid in seen_alias_ids:
                return
            seen_alias_ids.add(aid)
            aliases.append(
                {
                    "id": aid,
                    "food_id": food_id,
                    "owner_id": None,
                    "alias": alias_text,
                    "kind": alias_kind,
                    "store": store,
                }
            )

        # Tên chính ở dạng canonical để nhánh alias luôn đầy đủ
        add_alias(name_vi, "canonical")

        for alias_text in _split_pipe(row.get("aliases")):
            add_alias(alias_text, "regional")

        for abbrev in _split_pipe(row.get("bhx_aliases")):
            add_alias(abbrev, "receipt_abbrev", store="bhx")

        for abbrev in _split_pipe(row.get("maxidi_aliases")):
            add_alias(abbrev, "receipt_abbrev", store="maxidi")

    # Đẩy bản ghi `raw` trước để đảm bảo khóa ngoại `raw_food_id` của bản ghi `cooked` tồn tại
    return foods_raw + foods_other, aliases, food_id_by_key


def load_portion_units_csv(
    csv_path: Path, food_id_by_key: dict[tuple[str, str], str]
) -> list[dict[str, Any]]:
    units: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for idx, row in enumerate(reader, start=2):
            unit_name = (row.get("unit_name") or "").strip()
            grams = float(row["grams"])
            if not unit_name or grams <= 0:
                raise ValueError(f"portion_units dòng {idx}: unit_name/grams không hợp lệ")

            food_name = _opt_str(row.get("food_name"))
            food_state = _opt_str(row.get("food_state"))
            food_id: str | None = None
            if food_name:
                if not food_state:
                    raise ValueError(
                        f"portion_units dòng {idx} ({food_name}): thiếu food_state"
                    )
                key = (vn_norm(food_name), food_state)
                if key not in food_id_by_key:
                    raise ValueError(
                        f"portion_units dòng {idx}: không tìm thấy món {key} trong foods CSV"
                    )
                food_id = food_id_by_key[key]

            uid = deterministic_unit_id(food_id, unit_name)
            if uid in seen_ids:
                raise ValueError(
                    f"portion_units dòng {idx}: trùng đơn vị ({food_name}, {unit_name})"
                )
            seen_ids.add(uid)
            units.append(
                {
                    "id": uid,
                    "owner_id": None,
                    "food_id": food_id,
                    "unit_name": unit_name,
                    "grams": grams,
                }
            )

    return units


def postgrest_upsert(
    client: httpx.Client,
    supabase_url: str,
    service_key: str,
    table: str,
    rows: list[dict[str, Any]],
    chunk_size: int = 50,
) -> None:
    url = f"{supabase_url.rstrip('/')}/rest/v1/{table}"
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }
    for i in range(0, len(rows), chunk_size):
        chunk = rows[i : i + chunk_size]
        resp = client.post(url, params={"on_conflict": "id"}, headers=headers, json=chunk)
        if resp.status_code >= 400:
            raise RuntimeError(
                f"Upsert bảng '{table}' thất bại (HTTP {resp.status_code}): {resp.text}"
            )


def main() -> None:
    parser = argparse.ArgumentParser(description="Nạp dữ liệu dinh dưỡng LẠNG lên Supabase")
    parser.add_argument(
        "--foods-csv",
        type=Path,
        default=DATA_DIR / "foods_v1.csv",
        help="Đường dẫn file foods CSV",
    )
    parser.add_argument(
        "--units-csv",
        type=Path,
        default=DATA_DIR / "portion_units_v1.csv",
        help="Đường dẫn file portion_units CSV",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Chỉ kiểm tra dữ liệu CSV cục bộ, không gọi Supabase",
    )
    args = parser.parse_args()

    foods, aliases, food_id_by_key = load_foods_csv(args.foods_csv)
    units = load_portion_units_csv(args.units_csv, food_id_by_key)

    print(
        f"[seed_db] Hợp lệ: {len(foods)} foods, {len(aliases)} food_aliases, {len(units)} portion_units."
    )
    if args.dry_run:
        print("[seed_db] Chế độ --dry-run: bỏ qua bước ghi lên Supabase.")
        return

    load_tools_env()
    supabase_url = require_env("SUPABASE_URL")
    service_key = require_env("SUPABASE_SERVICE_ROLE_KEY")

    with httpx.Client(timeout=30.0) as client:
        # Upsert foods: tách raw trước, cooked/na sau để raw_food_id luôn hợp lệ
        raw_foods = [r for r in foods if r["state"] == "raw"]
        other_foods = [r for r in foods if r["state"] != "raw"]
        if raw_foods:
            postgrest_upsert(client, supabase_url, service_key, "foods", raw_foods)
        if other_foods:
            postgrest_upsert(client, supabase_url, service_key, "foods", other_foods)

        if aliases:
            postgrest_upsert(client, supabase_url, service_key, "food_aliases", aliases)
        if units:
            postgrest_upsert(client, supabase_url, service_key, "portion_units", units)

    print("[seed_db] Hoàn tất upsert lên Supabase!")


if __name__ == "__main__":
    main()
