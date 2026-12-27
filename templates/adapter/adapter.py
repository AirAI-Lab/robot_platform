#!/usr/bin/env python3
"""Minimal read-only unmanned-system adapter template."""

from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


SCHEMA_VERSION = "robot_platform.state.v1"
USER_AGENT = "{{ADAPTER_SLUG}}/0.1"


def parse_env_file(path: str) -> dict[str, str]:
    values: dict[str, str] = {}
    for raw_line in Path(path).read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        values[key.strip()] = value.strip()
    return values


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def get_json(url: str, timeout: float) -> tuple[Any, str | None]:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8")), None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
        return {}, str(error)
    except Exception as error:  # Keep one bad source endpoint from crashing the adapter.
        return {}, str(error)


class ReadonlyAdapter:
    """Replace the two sample endpoints with the target vehicle's read-only APIs."""

    def __init__(self, settings: dict[str, str]):
        self.settings = settings
        self.device_id = settings.get("DEVICE_ID", "{{DEVICE_ID}}")
        self.source = settings.get("ADAPTER_SOURCE", "{{ADAPTER_SLUG}}")
        self.base_url = settings.get("VEHICLE_API_BASE_URL", "").rstrip("/")
        self.kind = settings.get("VEHICLE_KIND", "other")

    def collect(self) -> dict[str, Any]:
        health, health_error = get_json(f"{self.base_url}/health", 5.0) if self.base_url else ({}, "VEHICLE_API_BASE_URL is empty")
        battery, battery_error = (
            get_json(f"{self.base_url}/battery", 5.0) if self.base_url else ({}, "VEHICLE_API_BASE_URL is empty")
        )
        online = isinstance(health, dict) and health.get("status") in {"ok", "healthy"} and not health_error
        blockers: list[str] = []
        if health_error:
            blockers.append("VEHICLE_HEALTH_UNAVAILABLE")
        if battery_error:
            blockers.append("VEHICLE_BATTERY_UNAVAILABLE")
        battery_level = battery.get("level") if isinstance(battery, dict) else None
        if isinstance(battery_level, (int, float)) and battery_level < 15:
            blockers.append("VEHICLE_BATTERY_LOW")

        return {
            "schema_version": SCHEMA_VERSION,
            "device_id": self.device_id,
            "kind": self.kind,
            "observed_at": utc_now(),
            "source": self.source,
            "online": bool(online),
            "safety": {
                "motion_allowed": online and not blockers,
                "control_authority": False,
                "read_only_mode": True,
                "command_output_blocked": True,
                "blockers": blockers,
            },
            "runtime": {
                "backend_online": bool(online),
                "collector_connected": not health_error,
                "readiness": health if isinstance(health, dict) else {},
            },
            "telemetry": {
                "connected": not health_error,
                "data_age_ms": None,
                "control_authority": False,
            },
            "video": {"online": False, "preferred_stream": "", "streams": []},
            "ai": {"online": False},
            "positioning": {"gnss": {}, "slam": {}},
            "autonomy": {"enabled": False, "dry_run": True},
            "errors": [message for message in (health_error, battery_error) if message],
        }


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", required=True, help="profile.env path")
    parser.add_argument("--interval", type=float, default=10.0)
    parser.add_argument("--once", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    settings = parse_env_file(args.config)
    adapter = ReadonlyAdapter(settings)
    while True:
        state = adapter.collect()
        print(json.dumps(state, ensure_ascii=False, separators=(",", ":")), flush=True)
        if args.once:
            return 0 if state["online"] else 1
        time.sleep(max(1.0, args.interval))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
