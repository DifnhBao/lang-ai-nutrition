r"""Kéo các mẫu eval chủ động (opt-in) từ bảng public.eval_samples và private bucket eval-media.

Chạy từ thư mục tools/:
  .\.venv\Scripts\python -m eval.pull_samples
"""

from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path
from typing import Any, Mapping, Sequence

import httpx

from ingest.common import TOOLS_DIR, load_tools_env, require_env

EVAL_DIR = TOOLS_DIR / "eval"
PULLED_MEDIA_DIR = EVAL_DIR / "pulled_media"
DEFAULT_OUTPUT_PATH = EVAL_DIR / "datasets" / "pulled_samples.jsonl"
EVAL_MEDIA_BUCKET = "eval-media"
SAMPLE_KINDS = ("text", "audio", "image_label", "image_receipt")


def default_ext_for_kind(sample_kind: str) -> str:
    if sample_kind == "audio":
        return ".m4a"
    if sample_kind in ("image_label", "image_receipt"):
        return ".jpg"
    return ".bin"


def build_local_media_relpath(
    sample_id: str,
    sample_kind: str,
    storage_path: str,
) -> str:
    """Tạo đường dẫn tương đối dưới tools/eval/ cho file media tải về."""
    ext = Path(storage_path).suffix.lower() or default_ext_for_kind(sample_kind)
    safe_id = "".join(ch for ch in str(sample_id) if ch.isalnum() or ch in ("-", "_"))
    return f"pulled_media/{sample_kind}_{safe_id}{ext}"


def _convert_expected_items(
    sample_kind: str,
    expected: Mapping[str, Any],
) -> list[dict[str, Any]]:
    raw_ingredients = expected.get("ingredients")
    if isinstance(raw_ingredients, list) and raw_ingredients:
        items: list[dict[str, Any]] = []
        for ing in raw_ingredients:
            if not isinstance(ing, Mapping):
                continue
            item: dict[str, Any] = {
                "food_name": str(ing.get("display_name") or ing.get("name_vi") or ing.get("food_name") or "").strip(),
                "state": "raw",
                "grams": float(ing.get("raw_grams") or ing.get("grams") or 0),
            }
            if ing.get("food_id"):
                item["expected_food_id"] = str(ing["food_id"])
            if ing.get("is_oil_suggestion"):
                item["expect_flag"] = "oil_suggestion"
            if item["food_name"]:
                items.append(item)
        return items

    raw_items = expected.get("items")
    if not isinstance(raw_items, list):
        return []

    items = []
    for entry in raw_items:
        if not isinstance(entry, Mapping):
            continue
        if sample_kind == "image_receipt":
            food_name = str(
                entry.get("name_vi")
                or entry.get("display_name")
                or entry.get("food_name")
                or entry.get("raw_label")
                or ""
            ).strip()
            item = {
                "food_name": food_name,
                "state": str(entry.get("state") or "raw"),
                "grams": float(entry.get("grams") or 0),
            }
            if entry.get("raw_label"):
                item["raw_label"] = str(entry["raw_label"])
            if entry.get("food_id"):
                item["expected_food_id"] = str(entry["food_id"])
            if food_name:
                items.append(item)
        else:
            food_name = str(
                entry.get("display_name")
                or entry.get("name_vi")
                or entry.get("food_name")
                or ""
            ).strip()
            item = {
                "food_name": food_name,
                "state": str(entry.get("state") or "cooked"),
                "grams": float(entry.get("grams") or 0),
            }
            if entry.get("food_id"):
                item["expected_food_id"] = str(entry["food_id"])
            flags = entry.get("flags")
            if isinstance(flags, list) and "ai_estimate" in flags:
                item["expect_flag"] = "ai_estimate"
            if food_name:
                items.append(item)
    return items


def _convert_expected_label(expected: Mapping[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {
        "product_name": str(expected.get("product_name") or "").strip(),
        "basis": str(expected.get("basis") or "per_100g"),
        "kcal": float(expected.get("kcal") or 0),
        "protein_g": float(expected.get("protein_g") or 0),
        "carb_g": float(expected.get("carb_g") or 0),
        "fat_g": float(expected.get("fat_g") or 0),
    }
    if expected.get("brand"):
        out["brand"] = str(expected["brand"])
    if expected.get("serving_size_g") is not None:
        out["serving_size_g"] = float(expected["serving_size_g"])
    if expected.get("serving_label"):
        out["serving_label"] = str(expected["serving_label"])
    return out


def normalize_eval_sample(
    row: Mapping[str, Any],
    local_media_relpath: str | None = None,
) -> dict[str, Any]:
    """Chuyển 1 bản ghi từ public.eval_samples sang định dạng JSONL chuẩn cho eval/run.py."""
    sample_id = str(row["id"])
    sample_kind = str(row.get("sample_kind") or "text")
    expected = row.get("expected") if isinstance(row.get("expected"), Mapping) else {}
    raw_ai = row.get("raw_ai_output") if isinstance(row.get("raw_ai_output"), Mapping) else {}

    fallback_intent = (
        "label"
        if sample_kind == "image_label"
        else ("purchase" if sample_kind == "image_receipt" else str(raw_ai.get("intent") or "meal"))
    )
    expected_intent = str(expected.get("intent") or fallback_intent)

    tags: list[str] = ["pulled", sample_kind]
    notes_raw = row.get("notes")
    if isinstance(notes_raw, str) and notes_raw.strip():
        for part in notes_raw.split(","):
            tok = part.strip()
            if tok and tok not in tags:
                tags.append(tok)

    record: dict[str, Any] = {
        "id": f"pulled_{sample_id[:8]}",
        "eval_sample_id": sample_id,
        "sample_kind": sample_kind,
        "expected_intent": expected_intent,
        "tags": tags,
    }
    if row.get("created_at"):
        record["created_at"] = str(row["created_at"])
    if notes_raw:
        record["notes"] = str(notes_raw)
    if row.get("storage_path"):
        record["storage_path"] = str(row["storage_path"])

    if sample_kind == "text":
        text_val = str(row.get("input_text") or expected.get("transcript") or raw_ai.get("transcript") or "").strip()
        record["text"] = text_val
        record["expected_items"] = _convert_expected_items(sample_kind, expected)
    elif sample_kind == "audio":
        if local_media_relpath:
            record["audio_path"] = local_media_relpath
        record["mime"] = "audio/mp4"
        script_val = str(row.get("input_text") or expected.get("transcript") or raw_ai.get("transcript") or "").strip()
        if script_val:
            record["script"] = script_val
        record["expected_items"] = _convert_expected_items(sample_kind, expected)
    elif sample_kind == "image_label":
        if local_media_relpath:
            record["image_path"] = local_media_relpath
        record["hint"] = "label"
        record["expected_label"] = _convert_expected_label(expected)
    elif sample_kind == "image_receipt":
        if local_media_relpath:
            record["image_path"] = local_media_relpath
        record["hint"] = "receipt"
        if expected.get("store"):
            record["expected_store"] = str(expected["store"])
        record["expected_items"] = _convert_expected_items(sample_kind, expected)
    else:
        record["expected_items"] = _convert_expected_items(sample_kind, expected)

    return record


def merge_pulled_samples(
    existing_rows: Sequence[Mapping[str, Any]],
    incoming_rows: Sequence[Mapping[str, Any]],
) -> tuple[list[dict[str, Any]], int, int]:
    """Gộp danh sách mẫu cũ và mới, lọc trùng theo eval_sample_id."""
    merged: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for row in existing_rows:
        sample_id = str(row.get("eval_sample_id") or "")
        if sample_id:
            if sample_id in seen_ids:
                continue
            seen_ids.add(sample_id)
        merged.append(dict(row))

    added = 0
    skipped_dup = 0
    for row in incoming_rows:
        sample_id = str(row.get("eval_sample_id") or "")
        if sample_id and sample_id in seen_ids:
            skipped_dup += 1
            continue
        if sample_id:
            seen_ids.add(sample_id)
        merged.append(dict(row))
        added += 1

    return merged, added, skipped_dup


def count_by_sample_kind(rows: Sequence[Mapping[str, Any]]) -> dict[str, int]:
    counts: Counter[str] = Counter()
    for row in rows:
        kind = str(row.get("sample_kind") or "unknown")
        counts[kind] += 1
    result = {k: counts.get(k, 0) for k in SAMPLE_KINDS}
    for k, v in counts.items():
        if k not in result:
            result[k] = v
    return result


def load_existing_jsonl(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    rows: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8") as f:
        for line in f:
            stripped = line.strip()
            if not stripped:
                continue
            rows.append(json.loads(stripped))
    return rows


def write_jsonl(path: Path, rows: Sequence[Mapping[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")


def fetch_eval_samples(
    client: httpx.Client,
    supabase_url: str,
    service_role_key: str,
) -> list[dict[str, Any]]:
    resp = client.get(
        f"{supabase_url.rstrip('/')}/rest/v1/eval_samples",
        headers={
            "apikey": service_role_key,
            "Authorization": f"Bearer {service_role_key}",
        },
        params={
            "select": "id,user_id,sample_kind,storage_path,input_text,raw_ai_output,expected,notes,created_at",
            "order": "created_at.asc",
            "limit": "1000",
        },
    )
    if resp.status_code >= 400:
        raise RuntimeError(
            f"Không đọc được bảng eval_samples (HTTP {resp.status_code}): {resp.text}"
        )
    data = resp.json()
    return list(data) if isinstance(data, list) else []


def download_eval_media(
    client: httpx.Client,
    supabase_url: str,
    service_role_key: str,
    storage_path: str,
    dest_path: Path,
    force: bool = False,
) -> bool:
    """Tải 1 tệp từ private bucket eval-media. Trả về True nếu vừa tải mới."""
    if dest_path.exists() and dest_path.stat().st_size > 0 and not force:
        return False

    clean_path = storage_path.lstrip("/")
    resp = client.get(
        f"{supabase_url.rstrip('/')}/storage/v1/object/{EVAL_MEDIA_BUCKET}/{clean_path}",
        headers={
            "apikey": service_role_key,
            "Authorization": f"Bearer {service_role_key}",
        },
    )
    if resp.status_code >= 400:
        raise RuntimeError(
            f"Không tải được media '{storage_path}' từ bucket '{EVAL_MEDIA_BUCKET}' "
            f"(HTTP {resp.status_code}): {resp.text}"
        )
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    dest_path.write_bytes(resp.content)
    return True


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Kéo các mẫu eval mới từ Supabase eval_samples & private bucket eval-media."
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT_PATH,
        help=f"Đường dẫn file JSONL đầu ra (mặc định: {DEFAULT_OUTPUT_PATH})",
    )
    parser.add_argument(
        "--force-download",
        action="store_true",
        help="Tải lại file media kể cả khi đã có sẵn trong pulled_media/",
    )
    args = parser.parse_args()

    load_tools_env()
    supabase_url = require_env("SUPABASE_URL")
    service_role_key = require_env("SUPABASE_SERVICE_ROLE_KEY")

    existing_rows = load_existing_jsonl(args.output)
    existing_ids = {
        str(r.get("eval_sample_id")) for r in existing_rows if r.get("eval_sample_id")
    }

    with httpx.Client(timeout=60.0) as client:
        db_rows = fetch_eval_samples(client, supabase_url, service_role_key)
        print(f"[pull_samples] Tìm thấy {len(db_rows)} bản ghi trong public.eval_samples.")

        incoming_normalized: list[dict[str, Any]] = []
        downloaded_files = 0

        for row in db_rows:
            sample_id = str(row["id"])
            sample_kind = str(row.get("sample_kind") or "text")
            storage_path = row.get("storage_path")
            local_relpath: str | None = None

            if isinstance(storage_path, str) and storage_path.strip():
                local_relpath = build_local_media_relpath(
                    sample_id=sample_id,
                    sample_kind=sample_kind,
                    storage_path=storage_path.strip(),
                )
                dest_file = EVAL_DIR / local_relpath
                if download_eval_media(
                    client=client,
                    supabase_url=supabase_url,
                    service_role_key=service_role_key,
                    storage_path=storage_path.strip(),
                    dest_path=dest_file,
                    force=args.force_download,
                ):
                    downloaded_files += 1
                    print(f"  [tải media] {storage_path} -> {local_relpath}")

            normalized = normalize_eval_sample(row, local_media_relpath=local_relpath)
            incoming_normalized.append(normalized)

    merged_rows, added, skipped_dup = merge_pulled_samples(
        existing_rows, incoming_normalized
    )
    write_jsonl(args.output, merged_rows)

    newly_added_rows = [
        r for r in incoming_normalized if str(r.get("eval_sample_id") or "") not in existing_ids
    ]
    new_counts = count_by_sample_kind(newly_added_rows)
    total_counts = count_by_sample_kind(merged_rows)

    print(
        f"[pull_samples] Đã ghi {args.output}: thêm mới {added} mẫu "
        f"(bỏ qua {skipped_dup} mẫu đã có), tải mới {downloaded_files} tệp media."
    )
    print(
        "[pull_samples] Mẫu mới theo loại: "
        + ", ".join(f"{k}={new_counts.get(k, 0)}" for k in SAMPLE_KINDS)
    )
    print(
        "[pull_samples] Tổng mẫu trong file theo loại: "
        + ", ".join(f"{k}={total_counts.get(k, 0)}" for k in SAMPLE_KINDS)
    )


if __name__ == "__main__":
    main()
