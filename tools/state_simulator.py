#!/usr/bin/env python3
"""Dependency-free generator for valid robot_platform.state.v1 messages."""

from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime, timezone
from typing import Any


KINDS = {"robot_dog", "vehicle", "drone", "other"}


def utc_now(offset_seconds: float = 0.0) -> str:
    moment = datetime.now(timezone.utc).timestamp() + offset_seconds
    return datetime.fromtimestamp(moment, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def build_state(
    device_id: str,
    kind: str,
    sequence: int = 0,
    online: bool = True,
    faults: frozenset[str] | set[str] = frozenset(),
) -> dict[str, Any]:
    if kind not in KINDS:
        raise ValueError(f"unsupported kind: {kind}; expected one of {sorted(KINDS)}")
    blockers: list[str] = []
    collector_connected = online and "collector" not in faults
    video_online = online and "video" not in faults
    ai_online = online and "ai" not in faults
    positioning_online = online and "positioning" not in faults
    if not online:
        blockers.append("SIMULATED_DEVICE_OFFLINE")
    if "collector" in faults:
        blockers.append("SIMULATED_COLLECTOR_DISCONNECTED")
    if "battery" in faults:
        blockers.append("SIMULATED_BATTERY_LOW")

    return {
        "schema_version": "robot_platform.state.v1",
        "device_id": device_id,
        "kind": kind,
        "observed_at": utc_now(),
        "source": f"{kind}_simulator",
        "online": online,
        "safety": {
            "motion_allowed": online and not blockers,
            "control_authority": False,
            "read_only_mode": True,
            "command_output_blocked": True,
            "blockers": blockers,
        },
        "runtime": {
            "backend_online": online,
            "collector_connected": collector_connected,
            "uptime_seconds": float(max(0, sequence * 10)),
            "readiness": {
                "simulated": True,
                "sequence": sequence,
                "safety": {"motionAllowed": online and not blockers, "blockers": blockers},
            },
        },
        "telemetry": {
            "connected": collector_connected,
            "data_age_ms": 5.0 if collector_connected else None,
            "control_authority": False,
        },
        "video": {
            "online": video_online,
            "preferred_stream": "color" if video_online else "",
            "streams": ["color"] if video_online else [],
        },
        "ai": {
            "online": ai_online,
            "enabled": ai_online,
            "model": "simulated-model.pt",
            "mode": "simulation",
        },
        "positioning": {
            "gnss": {
                "online": positioning_online,
                "fix_label": "RTK Fixed" if positioning_online else "No Fix",
                "latitude": 22.5901 + sequence * 0.00001,
                "longitude": 113.9345 + sequence * 0.00001,
            },
            "slam": {"tracking": positioning_online, "status": "tracking" if positioning_online else "idle"},
        },
        "autonomy": {
            "enabled": online,
            "dry_run": True,
            "nav2_available": online,
        },
        "errors": [] if online else ["simulated offline"],
    }


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--device-id", default="simulated_001")
    parser.add_argument("--kind", default="robot_dog", choices=sorted(KINDS))
    parser.add_argument("--count", type=int, default=1, help="number of snapshots; 0 means forever")
    parser.add_argument("--interval", type=float, default=1.0)
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--fault", action="append", default=[], choices=["collector", "video", "ai", "positioning", "battery"])
    args = parser.parse_args(argv)
    if args.interval <= 0:
        parser.error("--interval must be greater than zero")
    return args


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    sequence = 0
    while args.count == 0 or sequence < args.count:
        state = build_state(args.device_id, args.kind, sequence, not args.offline, frozenset(args.fault))
        print(json.dumps(state, ensure_ascii=False, separators=(",", ":")), flush=True)
        sequence += 1
        if args.count == 0 or sequence < args.count:
            time.sleep(args.interval)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
