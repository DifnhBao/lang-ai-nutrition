r"""Eval runner cho LẠNG (hỗ trợ --suite match và --suite parse cho text/audio/image_label/image_receipt).

Chạy từ thư mục tools/:
  .\.venv\Scripts\python -m eval.run --suite match --modes trgm_only,hybrid
  .\.venv\Scripts\python -m eval.run --suite parse --dataset eval/datasets/parse_text_v1.jsonl
  .\.venv\Scripts\python -m eval.run --suite parse --dataset eval/datasets/parse_audio_v1.jsonl
  .\.venv\Scripts\python -m eval.run --suite parse --dataset eval/datasets/parse_label_v1.jsonl
  .\.venv\Scripts\python -m eval.run --suite parse --dataset eval/datasets/parse_receipt_v1.jsonl
"""

from __future__ import annotations

import argparse
import base64
import datetime as dt
import io
import json
import sys
import time
import uuid
from pathlib import Path
from typing import Any

import httpx

from eval.metrics import (
    MatchEvalItem,
    ParseEvalItem,
    UnknownProbeResult,
    compute_match_metrics,
    compute_parse_metrics,
    suggest_hybrid_thresholds,
)
from ingest.common import TOOLS_DIR, load_tools_env, require_env

EVAL_DIR = TOOLS_DIR / "eval"
DATASETS_DIR = EVAL_DIR / "datasets"
REPORTS_DIR = EVAL_DIR / "reports"

# Một vài món lạ chưa có trong foods_v1.csv để hiệu chỉnh ngưỡng tách tầng 3 (ai_estimate)
DEFAULT_UNKNOWN_PROBES = [
    "thịt đà điểu nướng",
    "hạt chia hữu cơ",
    "bánh tráng trộn",
    "trứng cá hồi muối",
    "phô mai burrata",
]


def sign_in_eval_user(
    client: httpx.Client,
    supabase_url: str,
    anon_key: str,
    email: str,
    password: str,
) -> str:
    resp = client.post(
        f"{supabase_url.rstrip('/')}/auth/v1/token",
        params={"grant_type": "password"},
        headers={
            "apikey": anon_key,
            "Content-Type": "application/json",
        },
        json={"email": email, "password": password},
    )
    if resp.status_code >= 400:
        raise RuntimeError(
            f"Đăng nhập EVAL_USER thất bại (HTTP {resp.status_code}): {resp.text}"
        )
    data = resp.json()
    token = data.get("access_token")
    if not token:
        raise RuntimeError("Phản hồi đăng nhập không có access_token")
    return str(token)


def load_jsonl_dataset(path: Path, required_keys: tuple[str, ...]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8") as f:
        for lineno, line in enumerate(f, start=1):
            stripped = line.strip()
            if not stripped:
                continue
            row = json.loads(stripped)
            for req_key in required_keys:
                if req_key not in row:
                    raise ValueError(f"Thiếu trường '{req_key}' tại dòng {lineno} của {path}")
            rows.append(row)
    return rows


def call_match_endpoint(
    client: httpx.Client,
    supabase_url: str,
    anon_key: str,
    jwt: str,
    query: str,
    mode: str,
    state: str | None,
    k: int,
) -> tuple[list[dict[str, Any]], float, dict[str, Any]]:
    t0 = time.perf_counter()
    resp = client.post(
        f"{supabase_url.rstrip('/')}/functions/v1/match",
        headers={
            "apikey": anon_key,
            "Authorization": f"Bearer {jwt}",
            "Content-Type": "application/json",
        },
        json={
            "queries": [query],
            "mode": mode,
            "state": state,
            "k": k,
        },
    )
    wall_ms = (time.perf_counter() - t0) * 1000.0
    if resp.status_code >= 400:
        raise RuntimeError(
            f"/functions/v1/match lỗi (mode={mode}, query='{query}', HTTP {resp.status_code}): {resp.text}"
        )
    payload = resp.json()
    results = payload.get("results") or []
    candidates = results[0].get("candidates", []) if results else []
    meta = payload.get("meta") or {}
    server_ms = float(meta.get("total_ms", wall_ms))
    return candidates, server_ms, meta


def run_match_mode(
    client: httpx.Client,
    supabase_url: str,
    anon_key: str,
    jwt: str,
    dataset: list[dict[str, Any]],
    mode: str,
    k: int,
) -> tuple[list[MatchEvalItem], dict[str, Any]]:
    items: list[MatchEvalItem] = []
    for row in dataset:
        candidates, latency_ms, _ = call_match_endpoint(
            client=client,
            supabase_url=supabase_url,
            anon_key=anon_key,
            jwt=jwt,
            query=row["query"],
            mode=mode,
            state=row.get("state"),
            k=k,
        )
        items.append(
            MatchEvalItem(
                id=str(row["id"]),
                query=str(row["query"]),
                state=row.get("state"),
                expected_food_id=str(row["expected_food_id"]),
                expected_name_vi=str(row.get("expected_name_vi", "")),
                tags=tuple(row.get("tags") or ()),
                candidates=tuple(candidates),
                latency_ms=latency_ms,
            )
        )
    metrics = compute_match_metrics(items, k=3)
    return items, metrics


def run_unknown_probes(
    client: httpx.Client,
    supabase_url: str,
    anon_key: str,
    jwt: str,
    k: int,
) -> list[UnknownProbeResult]:
    probes: list[UnknownProbeResult] = []
    for query in DEFAULT_UNKNOWN_PROBES:
        candidates, _, _ = call_match_endpoint(
            client=client,
            supabase_url=supabase_url,
            anon_key=anon_key,
            jwt=jwt,
            query=query,
            mode="hybrid",
            state=None,
            k=k,
        )
        top = candidates[0] if candidates else None
        probes.append(
            UnknownProbeResult(
                query=query,
                top_name=top.get("name_vi") if top else None,
                score=float(top.get("score", 0.0)) if top else 0.0,
                trgm_sim=float(top.get("trgm_sim", 0.0)) if top else 0.0,
                vec_dist=(
                    float(top["vec_dist"])
                    if top and top.get("vec_dist") is not None
                    else None
                ),
                candidates=candidates,
            )
        )
    return probes


def fetch_ai_call_tokens(
    client: httpx.Client,
    supabase_url: str,
    anon_key: str,
    jwt: str,
    request_id: str,
) -> tuple[int | None, int | None]:
    resp = client.get(
        f"{supabase_url.rstrip('/')}/rest/v1/ai_calls",
        headers={
            "apikey": anon_key,
            "Authorization": f"Bearer {jwt}",
        },
        params={
            "request_id": f"eq.{request_id}",
            "select": "prompt_tokens,output_tokens",
            "limit": "1",
        },
    )
    if resp.status_code >= 400:
        return None, None
    rows = resp.json() or []
    if not rows:
        return None, None
    return rows[0].get("prompt_tokens"), rows[0].get("output_tokens")


def _infer_image_mime(image_path: Path) -> str:
    ext = image_path.suffix.lower()
    if ext == ".png":
        return "image/png"
    if ext == ".webp":
        return "image/webp"
    return "image/jpeg"


def prepare_image_base64(
    image_path: Path,
    max_long_edge: int = 1024,
    jpeg_quality: int = 70,
) -> tuple[str, str]:
    """Đọc ảnh cục bộ; nếu có Pillow thì resize cạnh dài <= 1024px và nén JPEG 0.7 giống app mobile."""
    try:
        from PIL import Image, ImageOps  # type: ignore

        with Image.open(image_path) as raw_img:
            img = ImageOps.exif_transpose(raw_img).convert("RGB")
            w, h = img.size
            if max(w, h) > max_long_edge:
                img.thumbnail((max_long_edge, max_long_edge), Image.Resampling.LANCZOS)
            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=jpeg_quality, optimize=True)
            return base64.b64encode(buf.getvalue()).decode("ascii"), "image/jpeg"
    except ImportError:
        raw_bytes = image_path.read_bytes()
        return base64.b64encode(raw_bytes).decode("ascii"), _infer_image_mime(image_path)


def run_parse_suite(
    client: httpx.Client,
    supabase_url: str,
    anon_key: str,
    jwt: str,
    dataset: list[dict[str, Any]],
) -> tuple[list[ParseEvalItem], dict[str, Any], int]:
    records: list[ParseEvalItem] = []
    skipped = 0
    now_iso = dt.datetime.now(dt.timezone(dt.timedelta(hours=7))).isoformat(timespec="seconds")

    for row in dataset:
        sample_id = str(row["id"])
        image_path_raw = row.get("image_path")
        audio_path_raw = row.get("audio_path")
        sample_kind = str(row.get("sample_kind") or "")
        row_hint = str(row.get("hint") or "")
        default_hint = "auto"

        is_receipt_sample = sample_kind == "image_receipt" or row_hint == "receipt"
        is_image_sample = bool(image_path_raw) or sample_kind in (
            "image_label",
            "image_receipt",
        )

        if is_image_sample:
            if not image_path_raw:
                print(f"  [bỏ qua] {sample_id}: thiếu trường image_path")
                skipped += 1
                continue
            image_file = EVAL_DIR / str(image_path_raw)
            if not image_file.exists():
                kind_label = "ảnh hóa đơn/tem cân" if is_receipt_sample else "ảnh nhãn"
                print(f"  [bỏ qua] {sample_id}: chưa có {kind_label} tại {image_file}")
                skipped += 1
                continue
            b64_data, mime = prepare_image_base64(image_file)
            if row.get("mime") and mime != "image/jpeg":
                mime = str(row["mime"])
            input_kind = "image_receipt" if is_receipt_sample else "image_label"
            default_hint = "receipt" if is_receipt_sample else "label"
            input_payload: dict[str, Any] = {
                "kind": "image",
                "media_b64": b64_data,
                "mime": mime,
            }
            input_label = f"[{input_kind}] {image_path_raw}"
        elif audio_path_raw:
            audio_file = EVAL_DIR / str(audio_path_raw)
            if not audio_file.exists():
                print(
                    f"  [bỏ qua] {sample_id}: chưa có tệp ghi âm tại {audio_file}"
                )
                skipped += 1
                continue
            b64_data = base64.b64encode(audio_file.read_bytes()).decode("ascii")
            input_kind = "audio"
            input_payload = {
                "kind": "audio",
                "media_b64": b64_data,
                "mime": str(row.get("mime", "audio/mp4")),
            }
            input_label = f"[audio] {audio_path_raw}"
        else:
            text_val = str(row.get("text", "")).strip()
            if not text_val:
                skipped += 1
                continue
            input_kind = "text"
            input_payload = {"kind": "text", "text": text_val}
            input_label = text_val

        setup_pot = row.get("setup_pot")
        temp_pot_id: str | None = None
        if setup_pot:
            pot_resp = client.post(
                f"{supabase_url.rstrip('/')}/rest/v1/rpc/commit_pot",
                headers={
                    "apikey": anon_key,
                    "Authorization": f"Bearer {jwt}",
                    "Content-Type": "application/json",
                },
                json={
                    "p_client_id": str(uuid.uuid4()),
                    "p_name": setup_pot["name"],
                    "p_cooking_method": setup_pot.get("cooking_method", "kho"),
                    "p_total_cooked_grams": setup_pot.get("total_cooked_grams"),
                    "p_planned_servings": setup_pot.get("planned_servings"),
                    "p_ingredients": setup_pot["ingredients"],
                },
            )
            if pot_resp.status_code >= 400:
                raise RuntimeError(
                    f"setup_pot (commit_pot) lỗi cho {sample_id} (HTTP {pot_resp.status_code}): {pot_resp.text}"
                )
            temp_pot_id = str(pot_resp.json()["pot_id"])

        try:
            payload: dict[str, Any] | None = None
            max_attempts = 4
            for attempt in range(1, max_attempts + 1):
                resp = client.post(
                    f"{supabase_url.rstrip('/')}/functions/v1/parse",
                    headers={
                        "apikey": anon_key,
                        "Authorization": f"Bearer {jwt}",
                        "Content-Type": "application/json",
                        "Idempotency-Key": str(uuid.uuid4()),
                    },
                    json={
                        "input": input_payload,
                        "hint": row.get("hint", default_hint),
                        "client_time": now_iso,
                        "tz": "Asia/Ho_Chi_Minh",
                    },
                )
                if resp.status_code < 400:
                    payload = resp.json()
                    break
                is_transient = resp.status_code in (429, 500, 502, 503, 504) and (
                    "503" in resp.text or "UNAVAILABLE" in resp.text or resp.status_code != 500
                )
                if is_transient and attempt < max_attempts:
                    wait_s = 3 * attempt
                    print(
                        f"  [retry {attempt}/{max_attempts - 1}] {sample_id}: HTTP {resp.status_code} tạm thời, chờ {wait_s}s..."
                    )
                    time.sleep(wait_s)
                    continue
                raise RuntimeError(
                    f"/functions/v1/parse lỗi cho {sample_id} (HTTP {resp.status_code}): {resp.text}"
                )
            assert payload is not None
        finally:
            if temp_pot_id:
                client.delete(
                    f"{supabase_url.rstrip('/')}/rest/v1/pots",
                    headers={
                        "apikey": anon_key,
                        "Authorization": f"Bearer {jwt}",
                    },
                    params={"id": f"eq.{temp_pot_id}"},
                )
        meta = payload.get("meta") or {}
        lat = meta.get("latency_ms") or {}
        request_id = str(payload.get("request_id", ""))
        prompt_tok, output_tok = (
            fetch_ai_call_tokens(client, supabase_url, anon_key, jwt, request_id)
            if request_id
            else (None, None)
        )

        records.append(
            ParseEvalItem(
                id=sample_id,
                input_kind=input_kind,
                input_label=input_label,
                expected_intent=str(row["expected_intent"]),
                expected_items=tuple(row.get("expected_items") or ()),
                tags=tuple(row.get("tags") or ()),
                actual_intent=str(payload.get("intent", "")),
                actual_transcript=payload.get("transcript"),
                actual_items=tuple(payload.get("items") or ()),
                model=str(meta.get("model", "")),
                escalated=bool(meta.get("escalated", False)),
                latency_llm_ms=float(lat.get("llm", 0.0)),
                latency_embed_ms=float(lat.get("embed", 0.0)),
                latency_match_ms=float(lat.get("match", 0.0)),
                latency_total_ms=float(lat.get("total", 0.0)),
                prompt_tokens=prompt_tok,
                output_tokens=output_tok,
                expected_label=row.get("expected_label"),
                actual_label=payload.get("label"),
                expected_store=row.get("expected_store"),
                actual_store=payload.get("store_detected"),
            )
        )

    metrics = compute_parse_metrics(records)
    return records, metrics, skipped


def _fmt_pct(val: float) -> str:
    return f"{val * 100:.1f}%"


def render_match_report(
    dataset_path: Path,
    mode_results: dict[str, tuple[list[MatchEvalItem], dict[str, Any]]],
    unknown_probes: list[UnknownProbeResult],
) -> str:
    now_str = dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    lines: list[str] = [
        f"# LẠNG — Báo cáo Eval `match` ({dt.date.today().isoformat()})",
        "",
        f"- Thời điểm chạy: `{now_str}`",
        f"- Dataset: `{dataset_path.name}` ({next(iter(mode_results.values()))[1]['total']} truy vấn)",
        f"- Chế độ đánh giá: `{', '.join(mode_results.keys())}`",
        "",
        "## 1. Bảng so sánh tổng quan",
        "",
        "| Mode | Top-1 Accuracy | Recall@3 | MRR | Rỗng (0 kết quả) | p50 latency (ms) | p95 latency (ms) |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]

    for mode, (_, m) in mode_results.items():
        lines.append(
            f"| `{mode}` | **{_fmt_pct(m['top1_accuracy'])}** ({m['top1_hits']}/{m['total']}) "
            f"| {_fmt_pct(m['recall_at_k'])} ({m['recall_at_k_hits']}/{m['total']}) "
            f"| {m['mrr']:.4f} | {m['empty_results']} | {m['p50_latency_ms']:.1f} | {m['p95_latency_ms']:.1f} |"
        )

    all_tags = sorted(
        {tag for _, m in mode_results.values() for tag in m["by_tag"].keys()}
    )
    if all_tags:
        lines.extend([
            "",
            "## 2. Phân rã theo nhóm truy vấn (Tag)",
            "",
            "| Tag | Số mẫu | "
            + " | ".join(f"`{mode}` Top-1 / R@3 / Empty" for mode in mode_results.keys())
            + " |",
            "|---|---:|" + "|".join("---:" for _ in mode_results.keys()) + "|",
        ])
        for tag in all_tags:
            sample_count = next(
                (m["by_tag"][tag]["total"] for _, m in mode_results.values() if tag in m["by_tag"]),
                0,
            )
            cells: list[str] = []
            for _, m in mode_results.values():
                tb = m["by_tag"].get(tag)
                if not tb:
                    cells.append("-")
                else:
                    cells.append(
                        f"{_fmt_pct(tb['top1_accuracy'])} / {_fmt_pct(tb['recall_at_k'])} / {tb['empty_results']}"
                    )
            lines.append(f"| `{tag}` | {sample_count} | " + " | ".join(cells) + " |")

    if "trgm_only" in mode_results:
        trgm_items, _ = mode_results["trgm_only"]
        trgm_misses = [it for it in trgm_items if not it.top1_hit]
        lines.extend(["", "## 3. Phân tích các truy vấn hụt ở `trgm_only`", ""])
        if not trgm_misses:
            lines.append("Không có truy vấn nào bị hụt Top-1 ở `trgm_only`.")
        else:
            lines.extend([
                "| ID | Query | Tags | Kỳ vọng | Top-1 `trgm_only` | `trgm_sim` | Số ứng viên |",
                "|---|---|---|---|---|---:|---:|",
            ])
            for it in trgm_misses:
                top = it.top1_candidate
                top_name = f"{top['name_vi']} ({top['state']})" if top else "_(rỗng)_"
                ts = f"{float(top['trgm_sim']):.3f}" if top else "0.000"
                lines.append(
                    f"| `{it.id}` | {it.query} | `{','.join(it.tags)}` | {it.expected_name_vi} "
                    f"| {top_name} | {ts} | {len(it.candidates)} |"
                )

    if "hybrid" in mode_results:
        hyb_items, hyb_metrics = mode_results["hybrid"]
        hyb_misses = [it for it in hyb_items if not it.top1_hit]
        lines.extend(["", "## 4. Phân tích các truy vấn hụt ở `hybrid`", ""])
        if not hyb_misses:
            lines.append("Không có truy vấn nào bị hụt Top-1 ở `hybrid`! (100% Top-1)")
        else:
            lines.extend([
                "| ID | Query | Tags | Kỳ vọng | Top-1 `hybrid` | Rank kỳ vọng | `score` | `trgm_sim` | `vec_dist` |",
                "|---|---|---|---|---|---:|---:|---:|---:|",
            ])
            for it in hyb_misses:
                top = it.top1_candidate
                top_name = f"{top['name_vi']} ({top['state']})" if top else "_(rỗng)_"
                sc = f"{float(top['score']):.4f}" if top else "0.0000"
                ts = f"{float(top['trgm_sim']):.3f}" if top else "0.000"
                vd = (
                    f"{float(top['vec_dist']):.3f}"
                    if top and top.get("vec_dist") is not None
                    else "-"
                )
                rk = str(it.rank) if it.rank is not None else "N/A"
                lines.append(
                    f"| `{it.id}` | {it.query} | `{','.join(it.tags)}` | {it.expected_name_vi} "
                    f"| {top_name} | {rk} | {sc} | {ts} | {vd} |"
                )

        lines.extend(["", "## 5. Hiệu chỉnh ngưỡng `T1, T2` & Kiểm tra món ngoài DB (`hybrid`)", ""])
        if unknown_probes:
            lines.extend([
                "| Truy vấn ngoài DB | Top-1 gần nhất | `score` | `trgm_sim` | `vec_dist` |",
                "|---|---|---:|---:|---:|",
            ])
            for p in unknown_probes:
                vd = f"{p.vec_dist:.4f}" if p.vec_dist is not None else "-"
                lines.append(
                    f"| {p.query} | {p.top_name or '_(rỗng)_'} | {p.score:.4f} | {p.trgm_sim:.3f} | {vd} |"
                )
            lines.append("")

        rec = suggest_hybrid_thresholds(hyb_metrics, unknown_probes)
        obs = rec["observed"]
        lines.extend([
            "**Phân bố đo được trên `hybrid`:**",
            f"- Hit Top-1 `score` p10: `{obs['hit_score_p10']}`",
            f"- Hit Top-1 `vec_dist` p90 / max: `{obs['hit_vec_p90']}` / `{obs['hit_vec_max']}`",
            f"- Unknown probe `vec_dist` min / `score` max: `{obs['unknown_vec_min']}` / `{obs['unknown_score_max']}`",
            "",
            "**Đề xuất ngưỡng thực tế cho `/parse`:**",
            f"- `MATCH_T1 = {rec['T1']}`",
            f"- `MATCH_T2 = {rec['T2']}`",
            f"- `MATCH_VEC_DIST_AUTO = {rec['vec_dist_auto']}` · `MATCH_VEC_DIST_FUZZY = {rec['vec_dist_fuzzy']}`",
        ])

    lines.append("")
    return "\n".join(lines)


def render_parse_report(
    dataset_path: Path,
    metrics: dict[str, Any],
    skipped: int,
) -> str:
    now_str = dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    lat = metrics["latency_ms"]
    cost = metrics["cost"]
    lm = metrics.get("label_metrics")
    rm = metrics.get("receipt_metrics")
    is_pure_label = lm is not None and lm["total"] == metrics["total"]
    is_pure_receipt = rm is not None and rm["total"] == metrics["total"]

    lines: list[str] = [
        f"# LẠNG — Báo cáo Eval `parse` ({dt.date.today().isoformat()})",
        "",
        f"- Thời điểm chạy: `{now_str}`",
        f"- Dataset: `{dataset_path.name}` ({metrics['total']} mẫu chạy, {skipped} mẫu bỏ qua)",
        "",
        "## 1. Chất lượng bóc tách",
        "",
        "| Chỉ số | Kết quả |",
        "|---|---:|",
        f"| **Intent Accuracy** | **{_fmt_pct(metrics['intent_accuracy'])}** ({metrics.get('intent_hits', 0)}/{metrics['total']}) |",
    ]

    if rm is not None:
        store_str = (
            f"**{_fmt_pct(rm['store_accuracy'])}** ({rm['store_hits']}/{rm['store_total']})"
            if rm["store_accuracy"] is not None
            else "N/A"
        )
        lines.extend([
            f"| **Store Accuracy** (`bhx`/`maxidi`/`other`) | {store_str} |",
            f"| **Receipt Match Top-1** | **{_fmt_pct(rm['match_top1_accuracy'])}** ({rm['match_top1_hits']}/{rm['match_top1_total']}) |",
        ])

    if lm is not None:
        kcal_abs = f"{lm['kcal_mae_abs']:.2f} kcal" if lm["kcal_mae_abs"] is not None else "N/A"
        kcal_pct = f"{lm['kcal_mae_pct']:.2f}%" if lm["kcal_mae_pct"] is not None else "N/A"
        p_err = f"{lm['protein_mae_g']:.2f}g" if lm["protein_mae_g"] is not None else "N/A"
        c_err = f"{lm['carb_mae_g']:.2f}g" if lm["carb_mae_g"] is not None else "N/A"
        f_err = f"{lm['fat_mae_g']:.2f}g" if lm["fat_mae_g"] is not None else "N/A"
        sg_err = f"{lm['serving_size_mae_pct']:.2f}%" if lm["serving_size_mae_pct"] is not None else "N/A"
        lines.extend([
            f"| **Label Basis Accuracy** | **{_fmt_pct(lm['basis_accuracy'])}** ({lm['basis_hits']}/{lm['total']}) |",
            f"| **Label kcal MAE (abs / %)** | **{kcal_abs}** ({kcal_pct}) |",
            f"| **Label Macro MAE (P / C / F)** | **{p_err} / {c_err} / {f_err}** |",
            f"| **Serving Size MAE (%)** | `{sg_err}` |",
        ])

    if not is_pure_label:
        lines.extend([
            f"| **Item F1** (Precision / Recall) | **{metrics['item_f1']:.4f}** ({metrics['item_precision']:.4f} / {metrics['item_recall']:.4f}) |",
            f"| **Gram MAE (%)** | **{metrics['gram_mae_pct']:.2f}%** |",
            f"| **State (Sống/Chín) Accuracy** | **{_fmt_pct(metrics['state_accuracy'])}** |",
            f"| **Flag Accuracy** (`ai_estimate`…) | `{_fmt_pct(metrics['flag_accuracy']) if metrics['flag_accuracy'] is not None else 'N/A'}` |",
        ])

    lines.extend([
        f"| **Số lượt nâng cấp `LLM_MODEL_HARD`** | `{metrics['escalated_count']}` |",
        "",
        "## 2. Độ trễ & Chi phí ước tính",
        "",
        "| Pha xử lý | p50 (ms) | p95 (ms) |",
        "|---|---:|---:|",
        f"| `llm` | {lat['llm']['p50']:.1f} | {lat['llm']['p95']:.1f} |",
        f"| `embed` | {lat['embed']['p50']:.1f} | {lat['embed']['p95']:.1f} |",
        f"| `match` | {lat['match']['p50']:.1f} | {lat['match']['p95']:.1f} |",
        f"| **`total`** | **{lat['total']['p50']:.1f}** | **{lat['total']['p95']:.1f}** |",
        "",
        f"- Chi phí ước tính trung bình/lần gọi: **\\${cost['mean_usd']:.6f}** (~**{cost['mean_vnd']:.2f} VND**)",
        f"- Tổng chi phí đợt chạy: `\\${cost['total_usd']:.6f}`",
        "",
        "## 3. Chi tiết từng mẫu",
        "",
    ])

    if is_pure_label:
        lines.extend([
            "| ID | Basis | kcal err | P / C / F err (g) | Total (ms) | LLM (ms) |",
            "|---|---|---:|---:|---:|---:|",
        ])
        for row in metrics["per_sample"]:
            basis_str = (
                f"{'OK' if row.get('basis_ok') else 'ERR'} (`{row.get('actual_basis')}`)"
            )
            kcal_str = (
                f"{row['kcal_err_abs']:.1f} ({row['kcal_err_pct']:.1f}%)"
                if row.get("kcal_err_abs") is not None
                else "N/A"
            )
            macro_str = (
                f"{row['protein_err_g']:.1f} / {row['carb_err_g']:.1f} / {row['fat_err_g']:.1f}"
                if row.get("protein_err_g") is not None
                else "N/A"
            )
            lines.append(
                f"| `{row['id']}` | {basis_str} | {kcal_str} | {macro_str} "
                f"| {row['latency_total_ms']:.0f} | {row['latency_llm_ms']:.0f} |"
            )
    elif is_pure_receipt:
        lines.extend([
            "| ID | Store | Khớp món | Match Top-1 | Item F1 | Gram MAE % | State | Total (ms) | LLM (ms) |",
            "|---|---|---:|---:|---:|---:|---:|---:|---:|",
        ])
        for row in metrics["per_sample"]:
            store_status = (
                "OK" if row.get("store_ok") is True else ("ERR" if row.get("store_ok") is False else "-")
            )
            store_str = f"{store_status} (`{row.get('actual_store') or 'none'}`)"
            lines.append(
                f"| `{row['id']}` | {store_str} | {row['matched']} | {row.get('match_top1', '-')} "
                f"| {row['item_f1']:.2f} | {row['gram_mae_pct']:.1f}% | {row['state_ok']} "
                f"| {row['latency_total_ms']:.0f} | {row['latency_llm_ms']:.0f} |"
            )
    else:
        lines.extend([
            "| ID | Loại | Khớp món | Item F1 | Gram MAE % | State | Total (ms) | LLM (ms) |",
            "|---|---|---:|---:|---:|---:|---:|---:|",
        ])
        for row in metrics["per_sample"]:
            lines.append(
                f"| `{row['id']}` | `{row['input_kind']}` | {row['matched']} | {row['item_f1']:.2f} "
                f"| {row['gram_mae_pct']:.1f}% | {row['state_ok']} | {row['latency_total_ms']:.0f} | {row['latency_llm_ms']:.0f} |"
            )

    lines.append("")
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Chạy bộ Eval cho LẠNG")
    parser.add_argument(
        "--suite",
        choices=["match", "parse"],
        default="match",
        help="Bộ eval cần chạy: match hoặc parse",
    )
    parser.add_argument(
        "--modes",
        default="trgm_only,hybrid",
        help="(Chỉ cho suite=match) Danh sách mode cách nhau bởi dấu phẩy",
    )
    parser.add_argument(
        "--dataset",
        type=Path,
        default=None,
        help="Đường dẫn file dataset jsonl",
    )
    parser.add_argument(
        "--k",
        type=int,
        default=5,
        help="(suite=match) Số ứng viên k (mặc định 5)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help="Đường dẫn file báo cáo markdown đầu ra",
    )
    parser.add_argument(
        "--skip-unknown-probes",
        action="store_true",
        help="(suite=match) Bỏ qua bước thăm dò các món ngoài DB",
    )
    args = parser.parse_args()

    load_tools_env()
    supabase_url = require_env("SUPABASE_URL")
    anon_key = require_env("SUPABASE_ANON_KEY")
    eval_email = require_env("EVAL_USER_EMAIL")
    eval_password = require_env("EVAL_USER_PASSWORD")

    if args.suite == "match":
        modes = [m.strip() for m in args.modes.split(",") if m.strip()]
        for m in modes:
            if m not in ("trgm_only", "hybrid"):
                raise SystemExit(f"Mode không hợp lệ: {m}")

        dataset_path = args.dataset or (DATASETS_DIR / "match_v1.jsonl")
        dataset = load_jsonl_dataset(dataset_path, ("id", "query", "expected_food_id"))
        print(f"[eval:match] Đã nạp {len(dataset)} mẫu từ {dataset_path}")

        with httpx.Client(timeout=60.0) as client:
            jwt = sign_in_eval_user(client, supabase_url, anon_key, eval_email, eval_password)
            print(f"[eval:match] Đăng nhập tài khoản test ({eval_email}) thành công.")

            mode_results: dict[str, tuple[list[MatchEvalItem], dict[str, Any]]] = {}
            for mode in modes:
                print(f"[eval:match] Đang chạy mode='{mode}' trên {len(dataset)} truy vấn...")
                items, metrics = run_match_mode(
                    client, supabase_url, anon_key, jwt, dataset, mode, args.k
                )
                mode_results[mode] = (items, metrics)
                print(
                    f"  -> {mode:10s} | Top-1: {_fmt_pct(metrics['top1_accuracy']):>6s} "
                    f"| R@3: {_fmt_pct(metrics['recall_at_k']):>6s} "
                    f"| MRR: {metrics['mrr']:.4f} "
                    f"| Empty: {metrics['empty_results']:>2d} "
                    f"| p50: {metrics['p50_latency_ms']:>5.1f}ms "
                    f"| p95: {metrics['p95_latency_ms']:>5.1f}ms"
                )

            unknown_probes: list[UnknownProbeResult] = []
            if "hybrid" in modes and not args.skip_unknown_probes:
                print(f"[eval:match] Đang chạy {len(DEFAULT_UNKNOWN_PROBES)} truy vấn thăm dò món ngoài DB...")
                unknown_probes = run_unknown_probes(
                    client, supabase_url, anon_key, jwt, args.k
                )

        report_md = render_match_report(dataset_path, mode_results, unknown_probes)
        REPORTS_DIR.mkdir(parents=True, exist_ok=True)
        out_path = args.output or (REPORTS_DIR / f"{dt.date.today().isoformat()}.md")
        out_path.write_text(report_md, encoding="utf-8")
        print(f"[eval:match] Đã xuất báo cáo tại: {out_path}")
        return

    # Suite parse (text, audio hoặc image_label)
    dataset_path = args.dataset or (DATASETS_DIR / "parse_text_v1.jsonl")
    dataset = load_jsonl_dataset(dataset_path, ("id", "expected_intent"))
    print(f"[eval:parse] Đã nạp {len(dataset)} mẫu từ {dataset_path}")

    with httpx.Client(timeout=90.0) as client:
        jwt = sign_in_eval_user(client, supabase_url, anon_key, eval_email, eval_password)
        print(f"[eval:parse] Đăng nhập tài khoản test ({eval_email}) thành công.")
        _, metrics, skipped = run_parse_suite(
            client, supabase_url, anon_key, jwt, dataset
        )

    lat = metrics["latency_ms"]
    cost = metrics["cost"]
    lm = metrics.get("label_metrics")
    rm = metrics.get("receipt_metrics")
    if lm is not None and lm["total"] == metrics["total"]:
        kcal_mae = f"{lm['kcal_mae_abs']:.1f}kcal ({lm['kcal_mae_pct']:.1f}%)" if lm["kcal_mae_abs"] is not None else "N/A"
        macro_mae = (
            f"P {lm['protein_mae_g']:.1f}g / C {lm['carb_mae_g']:.1f}g / F {lm['fat_mae_g']:.1f}g"
            if lm["protein_mae_g"] is not None
            else "N/A"
        )
        print(
            f"  -> parse:label ({metrics['total']} mẫu, bỏ qua {skipped}) "
            f"| Intent: {_fmt_pct(metrics['intent_accuracy'])} "
            f"| Basis: {_fmt_pct(lm['basis_accuracy'])} "
            f"| kcal MAE: {kcal_mae} "
            f"| Macro MAE: {macro_mae} "
            f"| p50 total: {lat['total']['p50']:.0f}ms (llm {lat['llm']['p50']:.0f}ms) "
            f"| ~${cost['mean_usd']:.6f}/call"
        )
    elif rm is not None and rm["total"] == metrics["total"]:
        store_acc = (
            _fmt_pct(rm["store_accuracy"]) if rm["store_accuracy"] is not None else "N/A"
        )
        print(
            f"  -> parse:receipt ({metrics['total']} mẫu, bỏ qua {skipped}) "
            f"| Store: {store_acc} "
            f"| Intent: {_fmt_pct(metrics['intent_accuracy'])} "
            f"| Item F1: {metrics['item_f1']:.4f} "
            f"| Gram MAE: {metrics['gram_mae_pct']:.1f}% "
            f"| Match Top-1: {_fmt_pct(rm['match_top1_accuracy'])} "
            f"| p50 total: {lat['total']['p50']:.0f}ms (llm {lat['llm']['p50']:.0f}ms / embed {lat['embed']['p50']:.0f}ms / match {lat['match']['p50']:.0f}ms) "
            f"| ~${cost['mean_usd']:.6f}/call"
        )
    else:
        print(
            f"  -> parse ({metrics['total']} mẫu, bỏ qua {skipped}) "
            f"| Intent: {_fmt_pct(metrics['intent_accuracy'])} "
            f"| Item F1: {metrics['item_f1']:.4f} "
            f"| Gram MAE: {metrics['gram_mae_pct']:.1f}% "
            f"| State: {_fmt_pct(metrics['state_accuracy'])} "
            f"| p50 total: {lat['total']['p50']:.0f}ms (llm {lat['llm']['p50']:.0f}ms / embed {lat['embed']['p50']:.0f}ms / match {lat['match']['p50']:.0f}ms) "
            f"| ~${cost['mean_usd']:.6f}/call"
        )

    report_md = render_parse_report(dataset_path, metrics, skipped)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    out_path = args.output or (REPORTS_DIR / f"{dt.date.today().isoformat()}-parse.md")
    out_path.write_text(report_md, encoding="utf-8")
    print(f"[eval:parse] Đã xuất báo cáo tại: {out_path}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[eval] LỖI: {exc}", file=sys.stderr)
        sys.exit(1)
