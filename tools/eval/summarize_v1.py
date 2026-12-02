r"""Tổng hợp số liệu Eval v1 và telemetry thực tế từ Supabase -> tools/eval/reports/v1_summary.md.

Chạy từ thư mục tools/:
  python -m eval.summarize_v1 \
    --match-report eval/reports/2026-12-02-match.md \
    --parse-text-report eval/reports/2026-12-02-parse-text.md \
    --parse-pulled-report eval/reports/2026-12-02-parse-pulled.md
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any, Mapping, Sequence

import httpx

from eval.metrics import VND_PER_USD, estimate_call_cost_usd, percentile
from ingest.common import TOOLS_DIR, load_tools_env, require_env

EVAL_DIR = TOOLS_DIR / "eval"
DATASETS_DIR = EVAL_DIR / "datasets"
REPORTS_DIR = EVAL_DIR / "reports"
DEFAULT_SUMMARY_PATH = REPORTS_DIR / "v1_summary.md"

SCAFFOLD_MEDIA_DATASETS: tuple[tuple[str, str, str], ...] = (
    ("parse_audio_v1.jsonl", "audio_path", "Giọng nói (audio)"),
    ("parse_label_v1.jsonl", "image_path", "Ảnh ① Nhãn dinh dưỡng"),
    ("parse_receipt_v1.jsonl", "image_path", "Ảnh ② Hóa đơn / Tem cân"),
)


def _fmt_pct(val: float | None) -> str:
    if val is None:
        return "N/A"
    return f"{val * 100:.1f}%"


def _normalize_input_kind(raw: str | None) -> str:
    kind = (raw or "").strip().lower()
    if kind in ("image_label", "image_receipt", "image"):
        return "image"
    if kind in ("audio", "voice"):
        return "audio"
    if kind == "text":
        return "text"
    return kind or "unknown"


def aggregate_ai_calls(rows: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """Tổng hợp telemetry từ bảng public.ai_calls."""
    total = len(rows)
    if total == 0:
        return {
            "total_calls": 0,
            "success_count": 0,
            "success_rate": None,
            "escalated_count": 0,
            "escalated_rate": None,
            "total_prompt_tokens": 0,
            "total_output_tokens": 0,
            "total_cost_usd": 0.0,
            "mean_cost_usd": 0.0,
            "mean_cost_vnd": 0.0,
            "overall_latency_ms": {"p50": 0.0, "p95": 0.0, "llm_p50": 0.0, "llm_p95": 0.0},
            "by_input_kind": {},
            "by_model": {},
        }

    success_count = 0
    escalated_count = 0
    total_prompt = 0
    total_output = 0
    total_cost = 0.0

    all_total_lat: list[float] = []
    all_llm_lat: list[float] = []
    by_kind_rows: dict[str, list[Mapping[str, Any]]] = defaultdict(list)
    model_counts: Counter[str] = Counter()

    for r in rows:
        is_ok = bool(r.get("success"))
        if is_ok:
            success_count += 1
        if bool(r.get("escalated")):
            escalated_count += 1

        p_tok = int(r.get("prompt_tokens") or 0)
        o_tok = int(r.get("output_tokens") or 0)
        total_prompt += p_tok
        total_output += o_tok

        model = str(r.get("model") or "")
        if model:
            model_counts[model] += 1
        total_cost += estimate_call_cost_usd(model, p_tok, o_tok)

        if r.get("latency_total_ms") is not None:
            all_total_lat.append(float(r["latency_total_ms"]))
        if r.get("latency_llm_ms") is not None:
            all_llm_lat.append(float(r["latency_llm_ms"]))

        kind = _normalize_input_kind(r.get("input_kind"))
        by_kind_rows[kind].append(r)

    by_input_kind: dict[str, dict[str, Any]] = {}
    ordered_kinds = ["text", "audio", "image"] + sorted(
        k for k in by_kind_rows.keys() if k not in ("text", "audio", "image")
    )
    for kind in ordered_kinds:
        bucket = by_kind_rows.get(kind, [])
        if not bucket:
            continue
        k_total = len(bucket)
        k_ok = sum(1 for r in bucket if bool(r.get("success")))
        k_esc = sum(1 for r in bucket if bool(r.get("escalated")))
        k_tot_lat = [
            float(r["latency_total_ms"])
            for r in bucket
            if r.get("latency_total_ms") is not None
        ]
        k_llm_lat = [
            float(r["latency_llm_ms"])
            for r in bucket
            if r.get("latency_llm_ms") is not None
        ]
        k_prompt = sum(int(r.get("prompt_tokens") or 0) for r in bucket)
        k_output = sum(int(r.get("output_tokens") or 0) for r in bucket)
        k_cost = sum(
            estimate_call_cost_usd(
                str(r.get("model") or ""),
                int(r.get("prompt_tokens") or 0),
                int(r.get("output_tokens") or 0),
            )
            for r in bucket
        )
        by_input_kind[kind] = {
            "count": k_total,
            "success_count": k_ok,
            "success_rate": round(k_ok / k_total, 4),
            "escalated_count": k_esc,
            "escalated_rate": round(k_esc / k_total, 4),
            "p50_total_ms": round(percentile(k_tot_lat, 50), 1),
            "p95_total_ms": round(percentile(k_tot_lat, 95), 1),
            "p50_llm_ms": round(percentile(k_llm_lat, 50), 1),
            "p95_llm_ms": round(percentile(k_llm_lat, 95), 1),
            "prompt_tokens": k_prompt,
            "output_tokens": k_output,
            "mean_cost_usd": round(k_cost / k_total, 6),
            "mean_cost_vnd": round((k_cost / k_total) * VND_PER_USD, 2),
        }

    mean_cost = total_cost / total
    return {
        "total_calls": total,
        "success_count": success_count,
        "success_rate": round(success_count / total, 4),
        "escalated_count": escalated_count,
        "escalated_rate": round(escalated_count / total, 4),
        "total_prompt_tokens": total_prompt,
        "total_output_tokens": total_output,
        "total_cost_usd": round(total_cost, 6),
        "mean_cost_usd": round(mean_cost, 6),
        "mean_cost_vnd": round(mean_cost * VND_PER_USD, 2),
        "overall_latency_ms": {
            "p50": round(percentile(all_total_lat, 50), 1),
            "p95": round(percentile(all_total_lat, 95), 1),
            "llm_p50": round(percentile(all_llm_lat, 50), 1),
            "llm_p95": round(percentile(all_llm_lat, 95), 1),
        },
        "by_input_kind": by_input_kind,
        "by_model": dict(model_counts.most_common()),
    }


def aggregate_meal_logs(rows: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """Tổng hợp số bữa đã ghi và tỷ lệ bữa không cần sửa (1 - avg(was_edited))."""
    total = len(rows)
    if total == 0:
        return {
            "total_meals": 0,
            "edited_meals": 0,
            "unedited_meals": 0,
            "no_edit_rate": None,
            "ai_meals": 0,
            "ai_no_edit_rate": None,
            "by_input_kind": {},
        }

    edited = sum(1 for r in rows if bool(r.get("was_edited")))
    unedited = total - edited

    ai_rows = [
        r for r in rows if str(r.get("input_kind") or "") in ("text", "audio", "image")
    ]
    ai_total = len(ai_rows)
    ai_unedited = sum(1 for r in ai_rows if not bool(r.get("was_edited")))

    by_kind: dict[str, dict[str, Any]] = {}
    grouped: dict[str, list[Mapping[str, Any]]] = defaultdict(list)
    for r in rows:
        grouped[str(r.get("input_kind") or "unknown")].append(r)
    for kind, bucket in sorted(grouped.items()):
        b_total = len(bucket)
        b_unedited = sum(1 for r in bucket if not bool(r.get("was_edited")))
        by_kind[kind] = {
            "count": b_total,
            "unedited": b_unedited,
            "no_edit_rate": round(b_unedited / b_total, 4),
        }

    return {
        "total_meals": total,
        "edited_meals": edited,
        "unedited_meals": unedited,
        "no_edit_rate": round(unedited / total, 4),
        "ai_meals": ai_total,
        "ai_no_edit_rate": round(ai_unedited / ai_total, 4) if ai_total > 0 else None,
        "by_input_kind": by_kind,
    }


def aggregate_eval_samples(rows: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    counts: Counter[str] = Counter()
    with_media = 0
    for r in rows:
        kind = str(r.get("sample_kind") or "unknown")
        counts[kind] += 1
        if r.get("storage_path"):
            with_media += 1
    by_kind = {
        k: counts.get(k, 0) for k in ("text", "audio", "image_label", "image_receipt")
    }
    for k, v in counts.items():
        if k not in by_kind:
            by_kind[k] = v
    return {
        "total": len(rows),
        "with_media": with_media,
        "by_kind": by_kind,
    }


def inspect_dataset_media_status(eval_dir: Path = EVAL_DIR) -> list[dict[str, Any]]:
    """Kiểm tra trung thực số mẫu khung vs số file media cục bộ hiện có cho audio/label/receipt."""
    statuses: list[dict[str, Any]] = []
    for filename, path_field, label in SCAFFOLD_MEDIA_DATASETS:
        ds_path = eval_dir / "datasets" / filename
        total_rows = 0
        present_files = 0
        if ds_path.exists():
            with ds_path.open("r", encoding="utf-8") as f:
                for line in f:
                    stripped = line.strip()
                    if not stripped:
                        continue
                    row = json.loads(stripped)
                    total_rows += 1
                    rel = row.get(path_field)
                    if rel and (eval_dir / str(rel)).exists():
                        present_files += 1
        statuses.append(
            {
                "dataset": filename,
                "label": label,
                "total_templates": total_rows,
                "local_media_present": present_files,
            }
        )
    return statuses


def extract_markdown_section(md_text: str, heading_prefix: str) -> str:
    """Trích nội dung 1 section bắt đầu bằng heading_prefix đến trước heading ## tiếp theo."""
    lines = md_text.splitlines()
    start_idx: int | None = None
    for i, line in enumerate(lines):
        if line.strip().startswith(heading_prefix):
            start_idx = i + 1
            break
    if start_idx is None:
        return ""
    out: list[str] = []
    for line in lines[start_idx:]:
        if re.match(r"^##\s+", line):
            break
        out.append(line)
    return "\n".join(out).strip()


def _fetch_all_rows(
    client: httpx.Client,
    supabase_url: str,
    service_role_key: str,
    table: str,
    select: str,
    extra_params: Mapping[str, str] | None = None,
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    page_size = 1000
    offset = 0
    while True:
        params = {"select": select, "limit": str(page_size), "offset": str(offset)}
        if extra_params:
            params.update(extra_params)
        resp = client.get(
            f"{supabase_url.rstrip('/')}/rest/v1/{table}",
            headers={
                "apikey": service_role_key,
                "Authorization": f"Bearer {service_role_key}",
            },
            params=params,
        )
        if resp.status_code >= 400:
            raise RuntimeError(
                f"Lỗi truy vấn bảng '{table}' (HTTP {resp.status_code}): {resp.text}"
            )
        batch = resp.json()
        if not isinstance(batch, list) or not batch:
            break
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows


def render_v1_summary(
    *,
    food_count: int,
    ai_stats: Mapping[str, Any],
    meal_stats: Mapping[str, Any],
    eval_sample_stats: Mapping[str, Any],
    scaffold_status: Sequence[Mapping[str, Any]],
    match_report_md: str | None,
    parse_text_report_md: str | None,
    parse_pulled_report_md: str | None,
    match_report_name: str | None = None,
    parse_text_report_name: str | None = None,
    parse_pulled_report_name: str | None = None,
) -> str:
    now_str = dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    lines: list[str] = [
        "# LẠNG — Báo cáo Tổng kết Benchmark & Vận hành v1",
        "",
        f"- Thời điểm tổng hợp: `{now_str}`",
        f"- Quy mô DB dinh dưỡng chung (`foods.owner_id IS NULL`): **{food_count} thực phẩm** (VN FCT + USDA, embedding 768 chiều)",
        f"- Nguồn dữ liệu: chạy thật trên Supabase `lang-dev` + Edge Functions production (`/match`, `/parse`) + telemetry `ai_calls` & `meal_logs`.",
        "",
        "---",
        "",
        "## 1. Hybrid Search (`trgm_only` vs `hybrid` — `pg_trgm` + `pgvector` HNSW + RRF)",
        "",
    ]

    if match_report_md:
        if match_report_name:
            lines.append(f"_Nguồn báo cáo chi tiết: `{match_report_name}`_")
            lines.append("")
        sec1 = extract_markdown_section(match_report_md, "## 1.")
        sec2 = extract_markdown_section(match_report_md, "## 2.")
        if sec1:
            lines.extend(["### 1.1 Tổng quan", "", sec1, ""])
        if sec2:
            lines.extend(["### 1.2 Phân rã theo nhóm truy vấn (Tag)", "", sec2, ""])
    else:
        lines.append("_Chưa có báo cáo `match` được chỉ định._\n")

    lines.extend([
        "---",
        "",
        "## 2. Chất lượng bóc tách `/parse`",
        "",
        "### 2.1 Bộ chuẩn `parse_text_v1.jsonl` (chữ — đa ý định: meal / cook / eat_from_pot / composite / unknown)",
        "",
    ])

    if parse_text_report_md:
        if parse_text_report_name:
            lines.append(f"_Nguồn báo cáo chi tiết: `{parse_text_report_name}`_")
            lines.append("")
        p_sec1 = extract_markdown_section(parse_text_report_md, "## 1.")
        p_sec2 = extract_markdown_section(parse_text_report_md, "## 2.")
        if p_sec1:
            lines.extend([p_sec1, ""])
        if p_sec2:
            lines.extend([p_sec2, ""])
    else:
        lines.append("_Chưa có báo cáo `parse_text_v1.jsonl`._\n")

    lines.extend([
        "### 2.2 Mẫu thật kéo về từ thiết bị S23 FE (`pulled_samples.jsonl` — opt-in từ `eval_samples`)",
        "",
    ])
    if parse_pulled_report_md:
        if parse_pulled_report_name:
            lines.append(f"_Nguồn báo cáo chi tiết: `{parse_pulled_report_name}`_")
            lines.append("")
        pp_sec1 = extract_markdown_section(parse_pulled_report_md, "## 1.")
        pp_sec2 = extract_markdown_section(parse_pulled_report_md, "## 2.")
        if pp_sec1:
            lines.extend([pp_sec1, ""])
        if pp_sec2:
            lines.extend([pp_sec2, ""])
    else:
        lines.append("_Chưa có mẫu kéo về nào chạy qua `/parse`._\n")

    lines.extend([
        "### 2.3 Trạng thái các bộ dataset media mẫu khung (minh bạch — không bịa số liệu)",
        "",
        "| Dataset | Loại | Số mẫu khung | File media cục bộ hiện có | Trạng thái |",
        "|---|---|---:|---:|---|",
    ])
    for st in scaffold_status:
        present = st["local_media_present"]
        total_t = st["total_templates"]
        status_text = (
            "Chưa có file cục bộ (bỏ qua khi chạy eval)"
            if present == 0
            else f"Sẵn sàng {present}/{total_t} file"
        )
        lines.append(
            f"| `{st['dataset']}` | {st['label']} | {total_t} | {present} | {status_text} |"
        )

    lines.extend([
        "",
        "---",
        "",
        "## 3. Vận hành thực tế từ Supabase (`ai_calls`, `meal_logs`, `eval_samples`)",
        "",
        "### 3.1 Tổng quan Telemetry & Chỉ số North Star",
        "",
        "| Chỉ số | Giá trị đo thực tế |",
        "|---|---:|",
        f"| Tổng số lần gọi AI (`ai_calls`) | **{ai_stats['total_calls']}** |",
        f"| Tỷ lệ thành công (`success = true`) | **{_fmt_pct(ai_stats['success_rate'])}** ({ai_stats['success_count']}/{ai_stats['total_calls']}) |",
        f"| Tỷ lệ nâng cấp `LLM_MODEL_HARD` (`escalated = true`) | **{_fmt_pct(ai_stats['escalated_rate'])}** ({ai_stats['escalated_count']}/{ai_stats['total_calls']}) |",
        f"| Tổng token tiêu thụ (prompt / output) | `{ai_stats['total_prompt_tokens']:,}` / `{ai_stats['total_output_tokens']:,}` |",
        f"| Chi phí ước tính trung bình / lần gọi | **\\${ai_stats['mean_cost_usd']:.6f}** (~**{ai_stats['mean_cost_vnd']:.2f} VND**) |",
        f"| Tổng chi phí ước tính toàn bộ `ai_calls` | `\\${ai_stats['total_cost_usd']:.6f}` |",
        f"| Tổng số bữa ăn đã ghi (`meal_logs`) | **{meal_stats['total_meals']}** |",
        f"| Tỷ lệ bữa **không cần sửa** (`1 - avg(was_edited)`) — toàn bộ | **{_fmt_pct(meal_stats['no_edit_rate'])}** ({meal_stats['unedited_meals']}/{meal_stats['total_meals']}) |",
        f"| Tỷ lệ bữa **không cần sửa** — riêng bữa qua AI (`text`/`audio`/`image`) | **{_fmt_pct(meal_stats['ai_no_edit_rate'])}** ({meal_stats['ai_meals']} bữa AI) |",
        f"| Số mẫu thu được từ nút opt-in **Đưa vào bộ eval** (`eval_samples`) | **{eval_sample_stats['total']}** (`text={eval_sample_stats['by_kind'].get('text', 0)}`, `audio={eval_sample_stats['by_kind'].get('audio', 0)}`, `image_label={eval_sample_stats['by_kind'].get('image_label', 0)}`, `image_receipt={eval_sample_stats['by_kind'].get('image_receipt', 0)}`) |",
        "",
        "### 3.2 Độ trễ `p50 / p95` & Chi phí theo phương thức nhập (`ai_calls`)",
        "",
        "| `input_kind` | Số lượt | Thành công | Escalated | Total p50 (ms) | Total p95 (ms) | LLM p50 (ms) | LLM p95 (ms) | Chi phí TB (USD / VND) |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ])

    for kind, row in ai_stats["by_input_kind"].items():
        lines.append(
            f"| `{kind}` | {row['count']} | {_fmt_pct(row['success_rate'])} | {_fmt_pct(row['escalated_rate'])} "
            f"| **{row['p50_total_ms']:.1f}** | {row['p95_total_ms']:.1f} "
            f"| {row['p50_llm_ms']:.1f} | {row['p95_llm_ms']:.1f} "
            f"| \\${row['mean_cost_usd']:.6f} ({row['mean_cost_vnd']:.2f}đ) |"
        )

    ov = ai_stats["overall_latency_ms"]
    lines.append(
        f"| **`all`** | **{ai_stats['total_calls']}** | **{_fmt_pct(ai_stats['success_rate'])}** | **{_fmt_pct(ai_stats['escalated_rate'])}** "
        f"| **{ov['p50']:.1f}** | **{ov['p95']:.1f}** "
        f"| {ov['llm_p50']:.1f} | {ov['llm_p95']:.1f} "
        f"| **\\${ai_stats['mean_cost_usd']:.6f}** ({ai_stats['mean_cost_vnd']:.2f}đ) |"
    )

    if meal_stats["by_input_kind"]:
        lines.extend([
            "",
            "### 3.3 Phân rã nhật ký bữa ăn theo nguồn nhập (`meal_logs`)",
            "",
            "| `input_kind` | Số bữa | Không phải sửa | Tỷ lệ không phải sửa |",
            "|---|---:|---:|---:|",
        ])
        for kind, row in meal_stats["by_input_kind"].items():
            lines.append(
                f"| `{kind}` | {row['count']} | {row['unedited']} | {_fmt_pct(row['no_edit_rate'])} |"
            )

    if ai_stats["by_model"]:
        lines.extend([
            "",
            "### 3.4 Phân bố model đã gọi (`ai_calls`)",
            "",
            "| Model | Số lượt |",
            "|---|---:|",
        ])
        for model, cnt in ai_stats["by_model"].items():
            lines.append(f"| `{model}` | {cnt} |")

    lines.append("")
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Tổng hợp telemetry Supabase và báo cáo Eval v1 -> v1_summary.md"
    )
    parser.add_argument("--match-report", type=Path, default=None)
    parser.add_argument("--parse-text-report", type=Path, default=None)
    parser.add_argument("--parse-pulled-report", type=Path, default=None)
    parser.add_argument("--output", type=Path, default=DEFAULT_SUMMARY_PATH)
    args = parser.parse_args()

    load_tools_env()
    supabase_url = require_env("SUPABASE_URL")
    service_role_key = require_env("SUPABASE_SERVICE_ROLE_KEY")

    with httpx.Client(timeout=60.0) as client:
        ai_rows = _fetch_all_rows(
            client,
            supabase_url,
            service_role_key,
            "ai_calls",
            "id,endpoint,input_kind,model,escalated,prompt_tokens,output_tokens,latency_llm_ms,latency_embed_ms,latency_match_ms,latency_total_ms,success,error_code,created_at",
        )
        meal_rows = _fetch_all_rows(
            client,
            supabase_url,
            service_role_key,
            "meal_logs",
            "id,input_kind,was_edited,created_at",
        )
        eval_rows = _fetch_all_rows(
            client,
            supabase_url,
            service_role_key,
            "eval_samples",
            "id,sample_kind,storage_path,created_at",
        )
        public_foods = _fetch_all_rows(
            client,
            supabase_url,
            service_role_key,
            "foods",
            "id",
            extra_params={"owner_id": "is.null"},
        )

    ai_stats = aggregate_ai_calls(ai_rows)
    meal_stats = aggregate_meal_logs(meal_rows)
    eval_sample_stats = aggregate_eval_samples(eval_rows)
    scaffold_status = inspect_dataset_media_status(EVAL_DIR)

    match_md = args.match_report.read_text(encoding="utf-8") if args.match_report and args.match_report.exists() else None
    parse_text_md = args.parse_text_report.read_text(encoding="utf-8") if args.parse_text_report and args.parse_text_report.exists() else None
    parse_pulled_md = args.parse_pulled_report.read_text(encoding="utf-8") if args.parse_pulled_report and args.parse_pulled_report.exists() else None

    summary_md = render_v1_summary(
        food_count=len(public_foods),
        ai_stats=ai_stats,
        meal_stats=meal_stats,
        eval_sample_stats=eval_sample_stats,
        scaffold_status=scaffold_status,
        match_report_md=match_md,
        parse_text_report_md=parse_text_md,
        parse_pulled_report_md=parse_pulled_md,
        match_report_name=args.match_report.name if args.match_report else None,
        parse_text_report_name=args.parse_text_report.name if args.parse_text_report else None,
        parse_pulled_report_name=args.parse_pulled_report.name if args.parse_pulled_report else None,
    )

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(summary_md, encoding="utf-8")
    print(f"[summarize_v1] Đã xuất báo cáo tổng kết v1 tại: {args.output}")
    print(
        f"[summarize_v1] ai_calls={ai_stats['total_calls']} (success={_fmt_pct(ai_stats['success_rate'])}, "
        f"escalated={_fmt_pct(ai_stats['escalated_rate'])}) | "
        f"meal_logs={meal_stats['total_meals']} (no_edit={_fmt_pct(meal_stats['no_edit_rate'])}) | "
        f"eval_samples={eval_sample_stats['total']} | public_foods={len(public_foods)}"
    )


if __name__ == "__main__":
    main()
