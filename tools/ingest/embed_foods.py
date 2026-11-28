r"""Sinh embedding 768 chiều (có chuẩn hóa L2) cho các dòng foods chưa có embedding.

Chạy từ thư mục tools/:
  .\.venv\Scripts\python -m ingest.embed_foods --dry-run
  .\.venv\Scripts\python -m ingest.embed_foods
"""

from __future__ import annotations

import argparse
import os
import time
from collections import defaultdict
from typing import Any

import httpx

from ingest.common import (
    build_embedding_text,
    format_pgvector,
    l2_normalize,
    load_tools_env,
    require_env,
)

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"


def fetch_foods_to_embed(
    client: httpx.Client,
    supabase_url: str,
    service_key: str,
    force: bool = False,
) -> list[dict[str, Any]]:
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
    }
    params: dict[str, str] = {
        "select": "id,name_vi,state,owner_id",
        "order": "name_vi.asc",
        "limit": "1000",
    }
    if not force:
        params["embedding"] = "is.null"

    resp = client.get(
        f"{supabase_url.rstrip('/')}/rest/v1/foods", headers=headers, params=params
    )
    resp.raise_for_status()
    return resp.json()


def fetch_aliases_map(
    client: httpx.Client,
    supabase_url: str,
    service_key: str,
) -> dict[str, list[str]]:
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
    }
    resp = client.get(
        f"{supabase_url.rstrip('/')}/rest/v1/food_aliases",
        headers=headers,
        params={"select": "food_id,alias,kind", "limit": "5000"},
    )
    resp.raise_for_status()
    by_food: dict[str, list[str]] = defaultdict(list)
    for row in resp.json():
        by_food[row["food_id"]].append(row["alias"])
    return by_food


def batch_embed_gemini(
    client: httpx.Client,
    api_key: str,
    model: str,
    dim: int,
    texts: list[str],
) -> list[list[float]]:
    url = f"{GEMINI_API_BASE}/models/{model}:batchEmbedContents"
    payload = {
        "requests": [
            {
                "model": f"models/{model}",
                "content": {"parts": [{"text": t}]},
                "taskType": "RETRIEVAL_DOCUMENT",
                "outputDimensionality": dim,
            }
            for t in texts
        ]
    }
    resp = client.post(
        url,
        headers={
            "x-goog-api-key": api_key,
            "Content-Type": "application/json",
        },
        json=payload,
    )
    if resp.status_code >= 400:
        raise RuntimeError(
            f"Gemini batchEmbedContents lỗi (HTTP {resp.status_code}): {resp.text}"
        )

    data = resp.json()
    embeddings = data.get("embeddings") or []
    if len(embeddings) != len(texts):
        raise RuntimeError(
            f"Số vector trả về ({len(embeddings)}) không khớp số văn bản ({len(texts)})"
        )

    normalized: list[list[float]] = []
    for item in embeddings:
        values = item.get("values") or []
        if len(values) < dim:
            raise RuntimeError(f"Chiều vector trả về ({len(values)}) nhỏ hơn EMBED_DIM={dim}")
        truncated = [float(x) for x in values[:dim]]
        normalized.append(l2_normalize(truncated))
    return normalized


def patch_food_embedding(
    client: httpx.Client,
    supabase_url: str,
    service_key: str,
    food_id: str,
    vector: list[float],
) -> None:
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    resp = client.patch(
        f"{supabase_url.rstrip('/')}/rest/v1/foods",
        params={"id": f"eq.{food_id}"},
        headers=headers,
        json={"embedding": format_pgvector(vector)},
    )
    if resp.status_code >= 400:
        raise RuntimeError(
            f"Cập nhật embedding cho food_id={food_id} lỗi (HTTP {resp.status_code}): {resp.text}"
        )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Sinh embedding 768 chiều (L2-normalized) cho bảng foods"
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=25,
        help="Số thực phẩm mỗi lô gọi batchEmbedContents (mặc định 25)",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Tạo lại embedding cho toàn bộ bảng foods (kể cả dòng đã có)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Chỉ tải danh sách món và in thử văn bản sẽ embed, không gọi Gemini",
    )
    args = parser.parse_args()

    load_tools_env()
    supabase_url = require_env("SUPABASE_URL")
    service_key = require_env("SUPABASE_SERVICE_ROLE_KEY")
    embed_model = require_env("EMBED_MODEL")
    embed_dim = int(os.getenv("EMBED_DIM", "768"))

    with httpx.Client(timeout=60.0) as client:
        foods = fetch_foods_to_embed(client, supabase_url, service_key, force=args.force)
        if not foods:
            print("[embed_foods] Không có món nào cần sinh embedding (embedding IS NULL = 0).")
            return

        aliases_map = fetch_aliases_map(client, supabase_url, service_key)
        texts = [
            build_embedding_text(f["name_vi"], f["state"], aliases_map.get(f["id"], []))
            for f in foods
        ]

        print(
            f"[embed_foods] Tìm thấy {len(foods)} món cần embed "
            f"(model={embed_model}, dim={embed_dim}, taskType=RETRIEVAL_DOCUMENT)."
        )
        if args.dry_run:
            for sample in texts[:5]:
                print(f"  • {sample}")
            print("[embed_foods] Chế độ --dry-run: dừng trước khi gọi Gemini.")
            return

        gemini_key = require_env("GEMINI_API_KEY")
        total_updated = 0
        t0 = time.perf_counter()

        for i in range(0, len(foods), args.batch_size):
            batch_foods = foods[i : i + args.batch_size]
            batch_texts = texts[i : i + args.batch_size]
            vectors = batch_embed_gemini(
                client, gemini_key, embed_model, embed_dim, batch_texts
            )
            for food, vec in zip(batch_foods, vectors):
                patch_food_embedding(client, supabase_url, service_key, food["id"], vec)
                total_updated += 1
            print(f"[embed_foods] Đã cập nhật {total_updated}/{len(foods)} món...")

        elapsed = time.perf_counter() - t0
        print(f"[embed_foods] Hoàn tất {total_updated} món trong {elapsed:.2f}s!")


if __name__ == "__main__":
    main()
