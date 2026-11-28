r"""Eval runner v0 cho LẠNG (M2: suite match so sánh trgm_only vs hybrid).

Chạy từ thư mục tools/:
  .\.venv\Scripts\python -m eval.run --suite match --modes trgm_only,hybrid
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
import time
from pathlib import Path
from typing import Any

import httpx

from eval.metrics import (
    MatchEvalItem,
    UnknownProbeResult,
    compute_match_metrics,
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


def load_match_dataset(path: Path) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8") as f:
        for lineno, line in enumerate(f, start=1):
            stripped = line.strip()
            if not stripped:
                continue
            row = json.loads(stripped)
            for req_key in ("id", "query", "expected_food_id"):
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
    # Dùng total_ms phía server (bao gồm embed + match) nếu có, fallback wall_ms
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


def _fmt_pct(val: float) -> str:
    return f"{val * 100:.1f}%"


def render_markdown_report(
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

    # Phân rã theo tag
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

    # Phân tích ngắn truy vấn bị hụt ở trgm_only
    if "trgm_only" in mode_results:
        trgm_items, _ = mode_results["trgm_only"]
        trgm_misses = [it for it in trgm_items if not it.top1_hit]
        lines.extend([
            "",
            "## 3. Phân tích các truy vấn hụt ở `trgm_only`",
            "",
        ])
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

    # Phân tích miss ở hybrid
    if "hybrid" in mode_results:
        hyb_items, hyb_metrics = mode_results["hybrid"]
        hyb_misses = [it for it in hyb_items if not it.top1_hit]
        lines.extend([
            "",
            "## 4. Phân tích các truy vấn hụt ở `hybrid`",
            "",
        ])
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

        # Thăm dò món lạ & đề xuất ngưỡng T1, T2
        lines.extend([
            "",
            "## 5. Hiệu chỉnh ngưỡng `T1, T2` & Kiểm tra món ngoài DB (`hybrid`)",
            "",
        ])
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
            f"- `MATCH_T1 = {rec['T1']}` (tự chọn ứng viên #1 khi `score >= T1`, hoặc `trgm_sim >= 0.55`, hoặc `vec_dist <= {rec['vec_dist_auto']}`)",
            f"- `MATCH_T2 = {rec['T2']}` (khớp mờ tầng 1 `low_confidence` khi `score >= T2` và `trgm_sim >= 0.30` hoặc `vec_dist <= {rec['vec_dist_fuzzy']}`)",
            f"- Dưới ngưỡng `MATCH_VEC_DIST_FUZZY = {rec['vec_dist_fuzzy']}` và `trgm_sim < 0.30` → kích hoạt dự phòng tầng 3 (`ai_estimate`).",
        ])

    lines.append("")
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Chạy bộ Eval cho LẠNG")
    parser.add_argument(
        "--suite",
        choices=["match"],
        default="match",
        help="Bộ eval cần chạy (M2 hỗ trợ 'match')",
    )
    parser.add_argument(
        "--modes",
        default="trgm_only,hybrid",
        help="Danh sách mode cách nhau bởi dấu phẩy (mặc định: trgm_only,hybrid)",
    )
    parser.add_argument(
        "--dataset",
        type=Path,
        default=DATASETS_DIR / "match_v1.jsonl",
        help="Đường dẫn file dataset jsonl",
    )
    parser.add_argument(
        "--k",
        type=int,
        default=5,
        help="Số ứng viên k yêu cầu từ /functions/v1/match (mặc định 5)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help="Đường dẫn file báo cáo markdown (mặc định tools/eval/reports/YYYY-MM-DD.md)",
    )
    parser.add_argument(
        "--skip-unknown-probes",
        action="store_true",
        help="Bỏ qua bước thăm dò các món ngoài DB",
    )
    args = parser.parse_args()

    modes = [m.strip() for m in args.modes.split(",") if m.strip()]
    for m in modes:
        if m not in ("trgm_only", "hybrid"):
            raise SystemExit(f"Mode không hợp lệ: {m}")

    load_tools_env()
    supabase_url = require_env("SUPABASE_URL")
    anon_key = require_env("SUPABASE_ANON_KEY")
    eval_email = require_env("EVAL_USER_EMAIL")
    eval_password = require_env("EVAL_USER_PASSWORD")

    dataset = load_match_dataset(args.dataset)
    print(f"[eval] Đã nạp {len(dataset)} mẫu từ {args.dataset}")

    with httpx.Client(timeout=60.0) as client:
        jwt = sign_in_eval_user(client, supabase_url, anon_key, eval_email, eval_password)
        print(f"[eval] Đăng nhập tài khoản test ({eval_email}) thành công.")

        mode_results: dict[str, tuple[list[MatchEvalItem], dict[str, Any]]] = {}
        for mode in modes:
            print(f"[eval] Đang chạy mode='{mode}' trên {len(dataset)} truy vấn...")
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
            print(f"[eval] Đang chạy {len(DEFAULT_UNKNOWN_PROBES)} truy vấn thăm dò món ngoài DB...")
            unknown_probes = run_unknown_probes(
                client, supabase_url, anon_key, jwt, args.k
            )

    report_md = render_markdown_report(args.dataset, mode_results, unknown_probes)

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    out_path = args.output or (REPORTS_DIR / f"{dt.date.today().isoformat()}.md")
    out_path.write_text(report_md, encoding="utf-8")
    print(f"[eval] Đã xuất báo cáo tại: {out_path}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[eval] LỖI: {exc}", file=sys.stderr)
        sys.exit(1)
