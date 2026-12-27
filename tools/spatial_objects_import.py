#!/usr/bin/env python3
"""
G0-01 spatial_objects 导入工具

用途：
  1. 读取校区资产清单（CSV / XLSX）；
  2. 字段映射到 spatial_objects 表；
  3. 校验必填字段、坐标范围、object_type 枚举；
  4. 按 object_id 去重；
  5. 生成可执行的 PostgreSQL INSERT ... ON CONFLICT SQL。

用法：
  python tools/spatial_objects_import.py input.csv -o spatial_objects_import.sql
  python tools/spatial_objects_import.py input.xlsx -o spatial_objects_import.sql

可选：
  --execute --dsn postgresql://user:pass@host:5432/db

说明：
  - XLSX 需要 openpyxl；CSV 无额外依赖。
  - 若 object_id 为空，将根据 object_name + longitude + latitude 生成稳定 ID。
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any, Iterable


ALLOWED_OBJECT_TYPES = {
    "DEVICE",
    "CAMERA",
    "SENSOR",
    "EDGE_NODE",
    "UAV",
    "UGV",
    "ROBOT",
    "ALERT",
    "REGION_CENTER",
}

CATEGORY_ALIASES = {
    "camera": "CAMERA",
    "摄像头": "CAMERA",
    "sensor": "SENSOR",
    "传感器": "SENSOR",
    "device": "DEVICE",
    "设备": "DEVICE",
    "edge_node": "EDGE_NODE",
    "边缘节点": "EDGE_NODE",
    "uav": "UAV",
    "无人机": "UAV",
    "ugv": "UGV",
    "机器人": "ROBOT",
    "robot": "ROBOT",
    "region_center": "REGION_CENTER",
    "区域中心": "REGION_CENTER",
}

REQUIRED_COLUMNS = {"object_name", "longitude", "latitude"}


def read_rows(path: Path) -> list[dict[str, str]]:
    suffix = path.suffix.lower()
    if suffix == ".csv":
        with path.open("r", encoding="utf-8-sig", newline="") as f:
            return [dict(row) for row in csv.DictReader(f)]
    if suffix in {".xlsx", ".xlsm"}:
        try:
            from openpyxl import load_workbook
        except ImportError as exc:
            raise SystemExit("XLSX 输入需要 openpyxl：pip install openpyxl") from exc
        wb = load_workbook(path, read_only=True, data_only=True)
        ws = wb.active
        rows = ws.iter_rows(values_only=True)
        header = [str(cell).strip() if cell is not None else "" for cell in next(rows)]
        result: list[dict[str, str]] = []
        for values in rows:
            if all(v is None or str(v).strip() == "" for v in values):
                continue
            row = {
                key: ("" if value is None else str(value).strip())
                for key, value in zip(header, values)
            }
            result.append(row)
        return result
    raise SystemExit(f"不支持的输入格式：{path.suffix}（仅支持 CSV / XLSX）")


def normalize_key(value: str) -> str:
    return re.sub(r"\s+", "_", value.strip()).lower()


def resolve_object_type(row: dict[str, str]) -> str:
    explicit = (row.get("object_type") or row.get("category") or "").strip()
    if explicit:
        key = normalize_key(explicit)
        if key.upper() in ALLOWED_OBJECT_TYPES:
            return key.upper()
        if key in CATEGORY_ALIASES:
            return CATEGORY_ALIASES[key]
        # 允许 layer_code 承载细分类别，object_type 统一归 DEVICE
        return "DEVICE"
    return "DEVICE"


def generate_object_id(row: dict[str, str]) -> str:
    explicit = (row.get("object_id") or "").strip()
    if explicit:
        return explicit
    raw = "|".join(
        [
            row.get("object_name", "").strip(),
            row.get("longitude", "").strip(),
            row.get("latitude", "").strip(),
        ]
    )
    digest = hashlib.sha1(raw.encode("utf-8")).hexdigest()[:10]
    return f"OBJ-{digest}"


def to_float(value: str | None, field: str) -> float:
    if value is None or value.strip() == "":
        raise ValueError(f"{field} 不能为空")
    try:
        return float(value)
    except ValueError as exc:
        raise ValueError(f"{field} 不是数字：{value}") from exc


def sql_literal(value: Any) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, (int, float)):
        return str(value)
    text = str(value).replace("'", "''")
    return f"'{text}'"


def build_record(row: dict[str, str], row_number: int) -> dict[str, Any]:
    object_name = (row.get("object_name") or "").strip()
    if not object_name:
        raise ValueError(f"第 {row_number} 行 object_name 为空")

    longitude = to_float(row.get("longitude"), "longitude")
    latitude = to_float(row.get("latitude"), "latitude")
    if not -180 <= longitude <= 180:
        raise ValueError(f"第 {row_number} 行 longitude 超界：{longitude}")
    if not -90 <= latitude <= 90:
        raise ValueError(f"第 {row_number} 行 latitude 超界：{latitude}")

    object_type = resolve_object_type(row)
    if object_type not in ALLOWED_OBJECT_TYPES:
        raise ValueError(f"第 {row_number} 行 object_type 非法：{object_type}")

    altitude_raw = (row.get("altitude") or "").strip()
    heading_raw = (row.get("heading") or "").strip()

    return {
        "object_id": generate_object_id(row),
        "object_name": object_name,
        "object_type": object_type,
        "longitude": longitude,
        "latitude": latitude,
        "altitude": float(altitude_raw) if altitude_raw else None,
        "heading": float(heading_raw) if heading_raw else None,
        "region_code": (row.get("region_code") or row.get("region") or "").strip() or None,
        "layer_code": (row.get("layer_code") or row.get("category") or "default").strip(),
        "ref_type": (row.get("ref_type") or "").strip() or None,
        "ref_id": (row.get("ref_id") or "").strip() or None,
        "status": (row.get("status") or "NORMAL").strip().upper(),
        "address": (row.get("address") or "").strip() or None,
        "description": (row.get("description") or "").strip() or None,
        "metadata": (row.get("metadata") or "").strip() or None,
        "coordinate_mode": "NORMALIZED",
        "polygon_json": '{"type": "Polygon", "coordinates": []}',
        "source_image_width": 1920,
        "source_image_height": 1080,
    }


def deduplicate(records: Iterable[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[str]]:
    seen: dict[str, dict[str, Any]] = {}
    warnings: list[str] = []
    for record in records:
        object_id = record["object_id"]
        if object_id in seen:
            warnings.append(f"重复 object_id，保留首条：{object_id}")
            continue
        seen[object_id] = record
    return list(seen.values()), warnings


def generate_sql(records: list[dict[str, Any]]) -> str:
    columns = [
        "object_id",
        "object_name",
        "object_type",
        "longitude",
        "latitude",
        "altitude",
        "heading",
        "region_code",
        "layer_code",
        "ref_type",
        "ref_id",
        "status",
        "address",
        "description",
        "metadata",
        "coordinate_mode",
        "polygon_json",
        "source_image_width",
        "source_image_height",
    ]
    update_columns = [c for c in columns if c != "object_id"]
    lines = [
        "-- Generated by tools/spatial_objects_import.py",
        "-- Target table: spatial_objects",
        "BEGIN;",
    ]
    for record in records:
        values = [sql_literal(record[c]) for c in columns]
        update_set = ", ".join(f"{c} = EXCLUDED.{c}" for c in update_columns)
        lines.append(
            "INSERT INTO spatial_objects ({}) VALUES ({}) "
            "ON CONFLICT (object_id) DO UPDATE SET {};".format(
                ", ".join(columns),
                ", ".join(values),
                update_set,
            )
        )
    lines.append("COMMIT;")
    return "\n".join(lines) + "\n"


def execute_sql(sql_text: str, dsn: str) -> None:
    try:
        import psycopg2
    except ImportError as exc:
        raise SystemExit("直接执行需要 psycopg2：pip install psycopg2-binary") from exc
    with psycopg2.connect(dsn) as conn:
        with conn.cursor() as cur:
            cur.execute(sql_text)


def main() -> int:
    parser = argparse.ArgumentParser(description="G0-01 spatial_objects 导入工具")
    parser.add_argument("input", help="CSV / XLSX 输入文件")
    parser.add_argument("-o", "--output", default="spatial_objects_import.sql", help="输出 SQL 文件")
    parser.add_argument("--execute", action="store_true", help="生成后直接执行 SQL")
    parser.add_argument("--dsn", help="PostgreSQL DSN，仅 --execute 时必填")
    args = parser.parse_args()

    input_path = Path(args.input)
    if not input_path.exists():
        print(f"输入文件不存在：{input_path}", file=sys.stderr)
        return 2

    rows = read_rows(input_path)
    if not rows:
        print("输入文件没有数据行", file=sys.stderr)
        return 2

    headers = set(rows[0].keys())
    missing = REQUIRED_COLUMNS - headers
    if missing:
        print(f"缺少必填列：{', '.join(sorted(missing))}", file=sys.stderr)
        return 2

    records: list[dict[str, Any]] = []
    errors: list[str] = []
    for index, row in enumerate(rows, start=2):
        try:
            records.append(build_record(row, index))
        except ValueError as exc:
            errors.append(str(exc))

    if errors:
        print("字段校验失败：", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
        return 1

    records, warnings = deduplicate(records)
    sql_text = generate_sql(records)
    output_path = Path(args.output)
    output_path.write_text(sql_text, encoding="utf-8")

    print(f"已生成 {len(records)} 条 spatial_objects 导入语句：{output_path}")
    for warning in warnings:
        print(f"[warn] {warning}")

    if args.execute:
        if not args.dsn:
            print("--execute 需要 --dsn", file=sys.stderr)
            return 2
        execute_sql(sql_text, args.dsn)
        print("已执行导入 SQL")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
