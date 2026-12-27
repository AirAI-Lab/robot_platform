#!/usr/bin/env python3
"""
G0-09 inspection_report（inference_result 生成）九字段完整率校验脚本

用途：
  1. 冻结 inspection_report 九字段清单；
  2. 查询最近 N 条 inspection_report（来源为 inference_result）；
  3. 校验九字段完整率；
  5. 输出 Markdown + JSON 证据。

运行环境：
  站点服务器 + Docker（edge_cloud_postgres 容器）

用法：
  python tools/verify_g009_report_fields.py \
    --limit 100 \
    --out-dir docs/acceptance/STG-0/G0-09
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
from datetime import datetime
from pathlib import Path


NINE_FIELDS = [
    "event_id",
    "event_time",
    "category",
    "wgs84_coordinate",
    "image_url",
    "description",
    "disposition",
    "review_status",
    "operator",
]


def run_psql(sql: str, container: str, db: str, user: str) -> list[list[str | None]]:
    docker_path = shutil.which("docker")
    if docker_path and docker_path.lower().endswith(".cmd"):
        prefix = ["cmd", "/c", docker_path]
    elif docker_path:
        prefix = [docker_path]
    else:
        prefix = ["docker"]
    cmd = [
        *prefix,
        "exec",
        container,
        "psql",
        "-U",
        user,
        "-d",
        db,
        "-At",
        "-F",
        "\t",
        "-c",
        sql,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if result.returncode != 0:
        raise RuntimeError(f"psql failed: {result.stderr.strip()}")
    rows = []
    for line in result.stdout.splitlines():
        if not line:
            continue
        rows.append([None if value == "" else value for value in line.split("\t")])
    return rows


def fetch_recent_reports(limit: int, container: str, db: str, user: str):
    sql = f"SELECT r.id::text, r.event_id, r.event_time::text, r.category, r.target_latitude::text, r.target_longitude::text, r.image_url, r.description, r.disposition, r.review_status, r.operator FROM inspection_reports r ORDER BY r.id DESC LIMIT {int(limit)};"
    return run_psql(sql, container, db, user)


def fetch_all_reports(container: str, db: str, user: str):
    sql = "SELECT r.id::text, r.event_id, r.event_time::text, r.category, r.target_latitude::text, r.target_longitude::text, r.image_url, r.description, r.disposition, r.review_status, r.operator FROM inspection_reports r ORDER BY r.id DESC;"
    return run_psql(sql, container, db, user)


def report_row_to_dict(row):
    keys = [
        "id",
        "event_id",
        "event_time",
        "category",
        "target_latitude",
        "target_longitude",
        "image_url",
        "description",
        "disposition",
        "review_status",
        "operator",
    ]
    return dict(zip(keys, row))


def validate_fields(row: dict) -> tuple[bool, list[str]]:
    missing = []
    if not row.get("event_id"):
        missing.append("event_id")
    if not row.get("event_time"):
        missing.append("event_time")
    if not row.get("category"):
        missing.append("category")
    if not row.get("target_latitude") or not row.get("target_longitude"):
        missing.append("wgs84_coordinate")
    if not row.get("image_url"):
        missing.append("image_url")
    if not row.get("description"):
        missing.append("description")
    if not row.get("disposition"):
        missing.append("disposition")
    if not row.get("review_status"):
        missing.append("review_status")
    if not row.get("operator"):
        missing.append("operator")
    return (not missing, missing)


def build_markdown(data: dict) -> str:
    lines = [
        "# G0-09 inspection_report（inference_result 生成）九字段完整率报告",
        "",
        f"- 生成时间：{data['generated_at']}",
        f"- 采样口径：最近 {data['sample_limit']} 条 inspection_report（实际 {data['sampled_inspection_reports']} 条）",
        f"- 全库 inspection_report：{data['total_reports']} 条",
        "",
        "## 冻结九字段",
        "",
        "| # | 字段 | 来源 |",
        "|---:|---|---|",
        "1 | event_id | inspection_reports.event_id |",
        "2 | event_time | inspection_reports.event_time |",
        "3 | category | inspection_reports.category |",
        "4 | wgs84_coordinate | target_latitude + target_longitude |",
        "5 | image_url | inspection_reports.image_url |",
        "6 | description | inspection_reports.description |",
        "7 | disposition | inspection_reports.disposition |",
        "8 | review_status | inspection_reports.review_status |",
        "9 | operator | inspection_reports.operator |",
        "",
        "## 结果",
        "",
        f"- 采样 inspection_report：{data['sampled_inspection_reports']}",
        f"- 九字段完整 report：{data['complete_reports']}",
        f"- 字段完整率：{data['completeness_percent']}%",
        f"- 全库 report：{data['total_reports']}",
        f"- 全库九字段完整 report：{data['total_complete_reports']}",
        f"- 全库字段完整率：{data['total_completeness_percent']}%",
        "",
        "## 结论",
        "",
    ]
    if data["completeness_percent"] == 100:
        lines.append("- 采样关联 report 九字段完整率 100%。")
    else:
        lines.append("- 采样关联 report 存在缺失字段。")
    if data["total_completeness_percent"] == 100:
        lines.append("- 全库 inspection_report 九字段完整率 100%。")
    else:
        lines.append("- 全库 inspection_report 存在缺失字段。")
    if data["matched_reports"] < data["sample_limit"]:
        lines.append(
            f"- 注意：当前 inspection_report 总数为 {data['matched_reports']}，低于目标采样 {data['sample_limit']} 条。"
        )
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=100)
    parser.add_argument("--container", default="edge_cloud_postgres")
    parser.add_argument("--db", default="edge_cloud")
    parser.add_argument("--user", default="admin")
    parser.add_argument("--out-dir", default="docs/acceptance/STG-0/G0-09")
    args = parser.parse_args()

    matched_rows = fetch_recent_reports(args.limit, args.container, args.db, args.user)
    all_rows = fetch_all_reports(args.container, args.db, args.user)

    matched_dicts = [report_row_to_dict(row) for row in matched_rows]
    all_dicts = [report_row_to_dict(row) for row in all_rows]

    matched_validations = [validate_fields(row) for row in matched_dicts]
    all_validations = [validate_fields(row) for row in all_dicts]

    complete_count = sum(1 for ok, _ in matched_validations if ok)
    total_complete_count = sum(1 for ok, _ in all_validations if ok)

    completeness = round(complete_count / len(matched_dicts) * 100, 2) if matched_dicts else 0.0
    total_completeness = round(total_complete_count / len(all_dicts) * 100, 2) if all_dicts else 0.0

    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    data = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "sample_limit": args.limit,
        "sampled_inspection_reports": len(matched_dicts),
        "matched_reports": len(matched_dicts),
        "complete_reports": complete_count,
        "completeness_percent": completeness,
        "total_reports": len(all_dicts),
        "total_complete_reports": total_complete_count,
        "total_completeness_percent": total_completeness,
        "nine_fields": NINE_FIELDS,
        "matched_report_validations": [
            {"id": row["id"], "complete": ok, "missing": missing}
            for row, (ok, missing) in zip(matched_dicts, matched_validations)
        ],
    }

    json_path = out_dir / f"g009-report-fields-{stamp}.json"
    md_path = out_dir / f"g009-report-fields-{stamp}.md"
    json_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    md_path.write_text(build_markdown(data), encoding="utf-8")

    print(f"采样 inspection_report：{len(matched_dicts)}")
    print(f"九字段完整：{complete_count}")
    print(f"字段完整率：{completeness}%")
    print(f"全库 report：{len(all_dicts)}")
    print(f"全库完整率：{total_completeness}%")
    print(f"证据：{md_path}")

    return 0 if completeness == 100 else 1


if __name__ == "__main__":
    raise SystemExit(main())
