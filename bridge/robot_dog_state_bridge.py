#!/usr/bin/env python3
"""Read-only robot_dog state adapter for robot_platform."""

from __future__ import annotations

import argparse
import json
import os
import signal
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Mapping
from datetime import datetime, timezone
from typing import Any

try:
    from .bridge_config import (
        ConfigurationError,
        load_endpoint_map,
        require_settings,
        resolve_endpoint_map_path,
        validate_endpoint_url,
    )
except ImportError:  # Direct execution: python bridge/robot_dog_state_bridge.py
    from bridge_config import (
        ConfigurationError,
        load_endpoint_map,
        require_settings,
        resolve_endpoint_map_path,
        validate_endpoint_url,
    )


SCHEMA_VERSION = "robot_platform.state.v1"
USER_AGENT = "robot-platform-bridge/0.2"


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def as_bool(value: Any) -> bool:
    return value is True


def as_float_or_none(value: Any) -> float | None:
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return float(value)
    return None


def endpoint_errors(results: Mapping[str, tuple[Any, str | None]]) -> list[str]:
    return [f"{name}: {error}" for name, (_, error) in results.items() if error]


def collect_readonly_snapshot(device_id: str, results: Mapping[str, tuple[Any, str | None]]) -> dict[str, Any]:
    health, _ = results.get("health", ({}, None))
    platform, _ = results.get("platform", ({}, None))
    readiness, _ = results.get("readiness", ({}, None))
    telemetry, _ = results.get("telemetry", ({}, None))
    video, _ = results.get("video", ({}, None))
    ai, _ = results.get("ai", ({}, None))
    gnss, _ = results.get("gnss", ({}, None))
    autonomy, _ = results.get("autonomy", ({}, None))

    readiness_summary = readiness.get("summary") if isinstance(readiness, dict) else {}
    readiness_safety = readiness.get("safety") if isinstance(readiness, dict) else None
    if not isinstance(readiness_safety, dict):
        readiness_safety = readiness_summary.get("safety", {}) if isinstance(readiness_summary, dict) else {}
    autonomy_bridge = autonomy.get("bridge", {}) if isinstance(autonomy, dict) else {}
    slam = autonomy.get("slam", {}) if isinstance(autonomy, dict) else {}

    backend_online = platform.get("status") == "healthy" or health.get("status") in {
        "connected",
        "disconnected",
    }
    collector_connected = as_bool(telemetry.get("collectorConnected")) or as_bool(
        health.get("collectorConnected")
    )
    telemetry_age = as_float_or_none(telemetry.get("dataAgeMs"))
    blockers = readiness_safety.get("blockers")
    if not isinstance(blockers, list):
        blockers = []
    if readiness_summary.get("robotConnected") is False and "ROBOT_NOT_CONNECTED" not in blockers:
        blockers.append("ROBOT_NOT_CONNECTED")
    motion_allowed = as_bool(readiness_safety.get("motionAllowed")) and not blockers
    control_authority = as_bool(telemetry.get("ctrlAuthority")) or as_bool(
        health.get("ctrlAuthority")
    )
    command_output_blocked = as_bool(readiness.get("commandOutputBlocked")) or as_bool(
        health.get("commandOutputBlocked")
    )
    streams = video.get("streams") if isinstance(video, dict) else None
    if not isinstance(streams, list):
        streams = []

    return {
        "schema_version": SCHEMA_VERSION,
        "device_id": device_id,
        "kind": "robot_dog",
        "observed_at": utc_now(),
        "source": "robot_dog",
        "online": bool(backend_online),
        "safety": {
            "motion_allowed": motion_allowed,
            "control_authority": control_authority,
            "read_only_mode": as_bool(health.get("readOnlyMode")),
            "command_output_blocked": command_output_blocked,
            "blockers": [str(item) for item in blockers],
        },
        "runtime": {
            "backend_online": bool(backend_online),
            "collector_connected": bool(collector_connected),
            "uptime_seconds": as_float_or_none(platform.get("uptimeSeconds")),
            "readiness": readiness_summary if isinstance(readiness_summary, dict) else {},
        },
        "telemetry": {
            "connected": as_bool(telemetry.get("connected")) or collector_connected,
            "data_age_ms": telemetry_age,
            "control_authority": control_authority,
        },
        "video": {
            "online": as_bool(video.get("online")),
            "preferred_stream": str(video.get("preferredStream") or ""),
            "streams": [str(item) for item in streams],
        },
        "ai": {
            "online": as_bool(ai.get("online")),
            "enabled": as_bool(ai.get("enabled")),
            "model": str(ai.get("model") or ""),
            "mode": str(ai.get("mode") or ""),
        },
        "positioning": {
            "gnss": {
                "online": as_bool(gnss.get("online")),
                "fix_label": str(gnss.get("fixLabel") or ""),
                "latitude": gnss.get("latitude") if isinstance(gnss, dict) else None,
                "longitude": gnss.get("longitude") if isinstance(gnss, dict) else None,
            },
            "slam": {
                "tracking": slam.get("trackingState") == "tracking"
                or slam.get("status") == "tracking",
                "odom_age_ms": as_float_or_none(autonomy_bridge.get("odomAgeMs")),
            },
        },
        "autonomy": {
            "enabled": as_bool(autonomy.get("enabled")),
            "dry_run": as_bool(autonomy.get("dryRun")),
            "nav2_available": as_bool(autonomy_bridge.get("nav2Available")),
        },
        "errors": endpoint_errors(results),
    }


def build_cloud_heartbeat(state: Mapping[str, Any], device_name: str, robot_ip: str) -> dict[str, Any]:
    return {
        "device_id": state["device_id"],
        "device_name": device_name,
        "device_type": "ROBOT_DOG",
        "ip": robot_ip,
        "agent_version": USER_AGENT,
        "model_id": state.get("ai", {}).get("model") or None,
        "uptime_seconds": state.get("runtime", {}).get("uptime_seconds"),
        "timestamp": state["observed_at"],
    }


def parse_env_file(path: str) -> dict[str, str]:
    values: dict[str, str] = {}
    with open(path, encoding="utf-8") as handle:
        for raw_line in handle:
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip()
    return values


class JsonHttpClient:
    def __init__(
        self,
        base_url: str,
        username: str = "",
        password: str = "",
        login_path: str = "/api/login",
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.username = username
        self.password = password
        self.cookie = ""
        self.login_path = login_path

    def request(
        self,
        path: str,
        *,
        method: str = "GET",
        payload: Mapping[str, Any] | None = None,
        retry_auth: bool = True,
    ) -> Any:
        headers = {"Accept": "application/json", "User-Agent": USER_AGENT}
        if self.cookie:
            headers["Cookie"] = self.cookie
        body = None
        if payload is not None:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json"
        request = urllib.request.Request(self.base_url + path, data=body, headers=headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=8) as response:
                set_cookie = response.headers.get("Set-Cookie")
                if set_cookie:
                    self.cookie = set_cookie.split(";", 1)[0]
                raw = response.read()
                return json.loads(raw.decode("utf-8")) if raw else {}
        except urllib.error.HTTPError as error:
            if error.code == 401 and retry_auth and self.username:
                self.login()
                return self.request(path, method=method, payload=payload, retry_auth=False)
            detail = error.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"HTTP {error.code}: {detail[:300]}") from error
        except Exception as error:
            raise RuntimeError(str(error)) from error

    def login(self) -> None:
        if not self.username:
            raise RuntimeError("robot_dog API requires credentials")
        self.request(
            self.login_path,
            method="POST",
            payload={"username": self.username, "password": self.password},
            retry_auth=False,
        )


class RobotDogBridge:
    def __init__(self, settings: Mapping[str, str], endpoints: Mapping[str, Mapping[str, str]]) -> None:
        self.robot_url = settings["ROBOT_BACKEND_URL"].rstrip("/")
        self.cloud_api_url = settings["CLOUD_API_BASE_URL"].rstrip("/")
        self.device_id = settings["DEVICE_ID"]
        self.device_name = settings.get("DEVICE_NAME", self.device_id)
        self.robot_ip = urllib.parse.urlparse(self.robot_url).hostname or ""
        self.username = settings.get("ROBOTDOG_USERNAME", "")
        self.password = settings.get("ROBOTDOG_PASSWORD", "")
        self.endpoints = endpoints
        self.robot_client = JsonHttpClient(
            self.robot_url,
            self.username,
            self.password,
            login_path=endpoints["state"]["login"],
        )
        self.cloud_client = JsonHttpClient(self.cloud_api_url)

    def collect(self) -> dict[str, Any]:
        if self.username:
            self.robot_client.login()
        endpoints = self.endpoints["state"]
        results: dict[str, tuple[Any, str | None]] = {}
        for name, path in endpoints.items():
            if name == "login":
                continue
            try:
                results[name] = (self.robot_client.request(path), None)
            except Exception as error:
                results[name] = ({}, str(error))
        return collect_readonly_snapshot(self.device_id, results)

    def cloud_register(self, state: Mapping[str, Any]) -> dict[str, Any]:
        heartbeat = build_cloud_heartbeat(state, self.device_name, self.robot_ip)
        result = self.cloud_client.request(self.endpoints["cloud"]["register"], method="POST", payload=heartbeat)
        return result if isinstance(result, dict) else {"result": result}

    def cloud_heartbeat(self, state: Mapping[str, Any]) -> dict[str, Any]:
        heartbeat = build_cloud_heartbeat(state, self.device_name, self.robot_ip)
        result = self.cloud_client.request(self.endpoints["cloud"]["heartbeat"], method="POST", payload=heartbeat)
        return result if isinstance(result, dict) else {"result": result}


def load_settings(args: argparse.Namespace) -> dict[str, str]:
    settings: dict[str, str] = {}
    if args.config:
        settings.update(parse_env_file(args.config))
    settings.update(
        {
            key: value
            for key, value in os.environ.items()
            if key
            in {
                "CLOUD_API_BASE_URL",
                "ROBOT_BACKEND_URL",
                "DEVICE_ID",
                "DEVICE_NAME",
                "ROBOTDOG_USERNAME",
                "ROBOTDOG_PASSWORD",
                "ROBOT_PLATFORM_PROFILE",
                "ROBOT_ENDPOINT_MAP_PATH",
            }
        }
    )
    require_settings(settings, ("CLOUD_API_BASE_URL", "ROBOT_BACKEND_URL", "DEVICE_ID"))
    settings["CLOUD_API_BASE_URL"] = validate_endpoint_url(
        "CLOUD_API_BASE_URL", settings["CLOUD_API_BASE_URL"], allowed_schemes={"http", "https"}
    )
    settings["ROBOT_BACKEND_URL"] = validate_endpoint_url(
        "ROBOT_BACKEND_URL", settings["ROBOT_BACKEND_URL"], allowed_schemes={"http", "https"}
    )
    settings["ROBOT_ENDPOINT_MAP_PATH"] = str(resolve_endpoint_map_path(settings))
    return settings


def emit(state: Mapping[str, Any], cloud_result: Mapping[str, Any] | None = None) -> None:
    output = dict(state)
    if cloud_result is not None:
        output["cloud"] = cloud_result
    print(json.dumps(output, ensure_ascii=False, separators=(",", ":")), flush=True)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", help="robot-dog runtime.env path")
    parser.add_argument(
        "--endpoint-map",
        help="carrier endpoint map path (defaults to profiles/<profile>/endpoints.json)",
    )
    parser.add_argument("--interval", type=float, default=10.0, help="poll interval seconds")
    parser.add_argument("--once", action="store_true", help="collect one snapshot and exit")
    parser.add_argument("--dry-run", action="store_true", help="do not report to cloud")
    parser.add_argument("--register", action="store_true", help="register before first heartbeat")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if args.interval <= 0:
        raise ValueError("--interval must be greater than zero")
    try:
        settings = load_settings(args)
        if args.endpoint_map:
            settings["ROBOT_ENDPOINT_MAP_PATH"] = args.endpoint_map
        endpoints = load_endpoint_map(settings["ROBOT_ENDPOINT_MAP_PATH"])
    except ConfigurationError as error:
        print(f"configuration error: {error}", file=sys.stderr)
        return 2
    bridge = RobotDogBridge(settings, endpoints)
    stop = False

    def request_stop(_signum: int, _frame: Any) -> None:
        nonlocal stop
        stop = True

    signal.signal(signal.SIGINT, request_stop)
    signal.signal(signal.SIGTERM, request_stop)

    registered = False
    while not stop:
        state = bridge.collect()
        cloud_result = None
        if not args.dry_run:
            if args.register and not registered:
                bridge.cloud_register(state)
                registered = True
            cloud_result = bridge.cloud_heartbeat(state)
        emit(state, cloud_result)
        if args.once:
            break
        time.sleep(args.interval)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
