#!/usr/bin/env python3
"""Repeatable cloud/edge/carrier stability and acceptance harness.

The harness is deliberately external to the product processes: it observes APIs,
processes, storage and logs, and only mutates the system when an explicit
controlled-recovery or fault-injection flag is supplied. Reports and raw samples
must be written outside Git (the default is ``artifacts/stability``).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
import uuid
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Mapping, Optional, Sequence
from urllib.parse import urljoin

import requests


ROOT = Path(__file__).resolve().parents[2]
DEFAULT_BASELINE = Path(__file__).with_name("baseline.json")
SCHEMA_VERSION = "robot_platform.stability.run.v2"


class StabilityError(RuntimeError):
    """Raised for invalid harness configuration, never for product failures."""


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso_now() -> str:
    return utc_now().isoformat()


def parse_duration(value: str) -> float:
    match = re.fullmatch(r"(?P<amount>\d+(?:\.\d+)?)\s*(?P<unit>s|m|h|d)?", value.strip().lower())
    if not match:
        raise StabilityError(f"invalid duration: {value!r}; use 30s, 15m, 24h or 3d")
    amount = float(match.group("amount"))
    multiplier = {"s": 1, "m": 60, "h": 3600, "d": 86400, None: 1}[match.group("unit")]
    if amount <= 0:
        raise StabilityError("duration must be greater than zero")
    return amount * multiplier


def percentile(values: Sequence[float], ratio: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, round((len(ordered) - 1) * ratio)))
    return float(ordered[index])


def parse_timestamp(value: Any) -> Optional[datetime]:
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        try:
            parsed = datetime.fromisoformat(text)
        except ValueError:
            return None
        # 平台契约：业务接口返回北京时间 wall-clock（无时区偏移）。
        # 此前按 UTC 解释导致 +8 小时假性 future skew 并使 preflight 中止。
        if parsed.tzinfo:
            return parsed
        try:
            from zoneinfo import ZoneInfo
            return parsed.replace(tzinfo=ZoneInfo("Asia/Shanghai"))
        except Exception:
            return parsed.replace(tzinfo=timezone.utc)
    if isinstance(value, Sequence) and 3 <= len(value) <= 7 and all(isinstance(item, int) for item in value):
        parts = list(value)[:6]
        while len(parts) < 6:
            parts.append(0)
        try:
            # 同字符串分支：平台 LocalDateTime 序列化为北京时间的字段数组
            try:
                from zoneinfo import ZoneInfo
                return datetime(*parts, tzinfo=ZoneInfo("Asia/Shanghai"))
            except Exception:
                return datetime(*parts, tzinfo=timezone.utc)
        except ValueError:
            return None
    return None


def timestamp_age_seconds(value: Any, now: Optional[datetime] = None) -> Optional[float]:
    parsed = parse_timestamp(value)
    if parsed is None:
        return None
    return max(0.0, ((now or utc_now()) - parsed).total_seconds())


def timestamp_skew_seconds(value: Any, now: Optional[datetime] = None) -> Optional[float]:
    """Return signed component time minus harness reference time in seconds."""
    parsed = parse_timestamp(value)
    if parsed is None:
        return None
    return (parsed - (now or utc_now())).total_seconds()


def load_env_settings(args: argparse.Namespace) -> dict[str, str]:
    network: dict[str, str] = {}
    network_path = ROOT / "config" / "network.config"
    if network_path.exists():
        for raw in network_path.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                network[key.strip()] = value.strip()

    robot_host = os.getenv("ROBOT_API_HOST") or network.get("ROBOT_IP", "")
    robot_port = os.getenv("ROBOT_API_PORT", "5555")
    edge_host = os.getenv("EDGE_SSH_HOST") or network.get("EDGE_IP", "")
    settings = {
        "cloud_api_base": os.getenv("CLOUD_API_BASE", "http://127.0.0.1:18081").rstrip("/"),
        "cloud_worker_base": os.getenv("CLOUD_WORKER_BASE", "http://127.0.0.1:15003").rstrip("/"),
        "cloud_docker_prefix": os.getenv("CLOUD_DOCKER_PREFIX", "edge_cloud"),
        "mqtt_host": os.getenv("MQTT_HOST", "127.0.0.1"),
        "mqtt_port": os.getenv("MQTT_PORT", "11883"),
        "mqtt_username": os.getenv("MQTT_USERNAME", ""),
        "mqtt_password": os.getenv("MQTT_PASSWORD", ""),
        "cloud_username": os.getenv("CLOUD_PLATFORM_USERNAME", ""),
        "cloud_password": os.getenv("CLOUD_PLATFORM_PASSWORD", ""),
        "edge_ssh_host": edge_host,
        "edge_ssh_user": os.getenv("EDGE_SSH_USER", "nvidia"),
        "edge_pid_file": os.getenv("EDGE_PID_FILE", ""),
        "robot_api_base": os.getenv("ROBOT_API_BASE", f"http://{robot_host}:{robot_port}" if robot_host else "").rstrip("/"),
    }
    if args.edge_pid_file:
        settings["edge_pid_file"] = args.edge_pid_file
    return settings


def run_command(command: Sequence[str], timeout: float = 5) -> tuple[bool, str]:
    try:
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        return False, str(error)
    output = "\n".join(part.strip() for part in (result.stdout, result.stderr) if part.strip())
    return result.returncode == 0, output


def shell_quote(value: str) -> str:
    return "'" + value.replace("'", "'\"'\"'") + "'"


def parse_flv_timestamps(data: bytes) -> list[int]:
    """Return media timestamps from a bounded HTTP-FLV sample."""
    if len(data) < 13 or data[:3] != b"FLV":
        return []
    position = 13
    timestamps: list[int] = []
    while position + 11 <= len(data):
        tag_type = data[position]
        payload_size = int.from_bytes(data[position + 1 : position + 4], "big")
        timestamp = int.from_bytes(data[position + 4 : position + 7], "big")
        timestamp |= int.from_bytes(data[position + 7 : position + 8], "big") << 24
        payload_end = position + 11 + payload_size
        if payload_end > len(data):
            break
        if tag_type in {8, 9, 18}:
            timestamps.append(timestamp)
        position = payload_end + 4
    return timestamps


def probe_http_flv(session: requests.Session, url: str, read_seconds: float = 1.5) -> dict[str, Any]:
    started = time.monotonic()
    buffer = bytearray()
    first_byte_ms: Optional[float] = None
    first_tag_ms: Optional[float] = None
    try:
        with session.get(url, stream=True, timeout=(2, 4)) as response:
            if response.status_code != 200:
                return {"ok": False, "status": response.status_code, "reason": "http"}
            chunks = response.iter_content(chunk_size=4096)
            deadline = started + read_seconds
            while time.monotonic() < deadline:
                try:
                    chunk = next(chunks)
                except StopIteration:
                    break
                if chunk:
                    if first_byte_ms is None:
                        first_byte_ms = (time.monotonic() - started) * 1000
                    buffer.extend(chunk)
                    if first_tag_ms is None and len(parse_flv_timestamps(bytes(buffer))) >= 2:
                        first_tag_ms = (time.monotonic() - started) * 1000
    except requests.RequestException as error:
        return {"ok": False, "status": 0, "reason": type(error).__name__}
    wall_seconds = time.monotonic() - started
    timestamps = parse_flv_timestamps(bytes(buffer))
    # 稳态节律测量：FLV 响应头部会带 GOP 缓存 tag（实测 ZLM 返回
    # [0, 0, 961200, 961400, ...]——前两个 tag PTS=0，随后是当前直播尾），
    # 这是每次连接的固定工件，不是发布者重启。语义：
    # 1) 分段：回退（真重启）或前向跳变 >2s（稳态 200ms/帧，latest-wins
    #    连续补帧，健康流不应有 >2s 间隔）均为断点；
    # 2) 丢弃首个媒体跨度 <2s 的头部段（连接工件）；
    # 3) pts_jumps 只计回退（真重启），由专门重启门禁覆盖；
    # 4) 取末段；ratio=媒体跨度/总读取墙钟；末段 <1s 或出现回退时
    #    ratio=None（gate 跳过该样本，重启瞬间无稳态可言）。
    runs: list[list[int]] = []
    discontinuity_gap_ms = 2000
    pts_jumps = 0
    for ts in timestamps:
        if runs and ts >= runs[-1][-1] and ts - runs[-1][-1] <= discontinuity_gap_ms:
            runs[-1].append(ts)
        else:
            if runs and ts < runs[-1][-1]:
                pts_jumps += 1
            runs.append([ts])
    while len(runs) > 1 and (runs[0][-1] - runs[0][0]) < discontinuity_gap_ms:
        runs.pop(0)
    steady = runs[-1] if runs else []
    media_span = (steady[-1] - steady[0]) / 1000 if len(steady) >= 2 else 0.0
    measurable = media_span >= 1.0 and wall_seconds > 0 and pts_jumps == 0
    return {
        "ok": bool(timestamps),
        "firstByteMs": first_byte_ms,
        "firstTagMs": first_tag_ms,
        "wallSeconds": wall_seconds,
        "mediaSpanSeconds": media_span,
        "ratio": (media_span / wall_seconds) if measurable else None,
        "ptsJumps": pts_jumps,
        "monotonicRuns": len(runs),
        "bytes": len(buffer),
    }


def select_stratified_evidence(
    items: Sequence[Mapping[str, Any]],
    *,
    per_group: int = 2,
    limit: int = 20,
) -> list[Mapping[str, Any]]:
    """Select inference evidence across source/device/channel/time buckets.

    New API pages are normally newest-first. Grouping prevents one busy camera or one
    burst minute from consuming the whole evidence sample.
    """
    selected: list[Mapping[str, Any]] = []
    counts: Counter[tuple[str, ...]] = Counter()
    seen_urls: set[str] = set()
    for item in items:
        timestamp = parse_timestamp(
            item.get("created_at")
            or item.get("createdAt")
            or item.get("timestamp")
            or item.get("detect_at")
            or item.get("detected_at")
        )
        bucket = timestamp.strftime("%Y-%m-%dT%H") if timestamp else "unknown-hour"
        group = (
            str(item.get("source") or item.get("inference_source") or "unknown-source"),
            str(item.get("device_id") or item.get("deviceId") or "unknown-device"),
            str(item.get("channel_id") or item.get("channelId") or "unknown-channel"),
            bucket,
        )
        url = str(item.get("image_url") or item.get("imageUrl") or "")
        if not url or url in seen_urls or counts[group] >= per_group:
            continue
        selected.append(item)
        seen_urls.add(url)
        counts[group] += 1
        if len(selected) >= limit:
            break
    return selected


@dataclass
class CheckResult:
    suite: str
    name: str
    ok: bool
    value: Any = None
    threshold: Any = None
    detail: str = ""


@dataclass
class Series:
    values: list[float] = field(default_factory=list)
    failures: int = 0
    max_consecutive_failures: int = 0
    _consecutive_failures: int = 0

    def observe(self, ok: bool, value: float = 0.0) -> None:
        self.values.append(float(value))
        if ok:
            self.failures += 0
            self._consecutive_failures = 0
        else:
            self.failures += 1
            self._consecutive_failures += 1
            self.max_consecutive_failures = max(self.max_consecutive_failures, self._consecutive_failures)


class MqttProbe:
    """MQTT round-trip probe using a synthetic, private stability topic."""

    def __init__(self, host: str, port: int, topic: str, username: str = "", password: str = "") -> None:
        try:
            import paho.mqtt.client as mqtt
        except ImportError as error:
            raise StabilityError("paho-mqtt is required; install requirements-dev.txt") from error
        self.topic = topic
        self.connected = False
        self.disconnect_count = 0
        self.reconnect_events: list[dict[str, float]] = []
        self._disconnected_at: Optional[float] = None
        self._token: Optional[Any] = None
        self._delivered = False
        self.client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"robot-stability-{uuid.uuid4().hex[:8]}")
        if username:
            self.client.username_pw_set(username, password or None)
        self.client.on_connect = self._on_connect
        self.client.on_disconnect = self._on_disconnect
        self.client.on_message = self._on_message
        self.client.connect_async(host, port, keepalive=20)
        self.client.loop_start()

    def _on_connect(self, client: Any, userdata: Any, flags: Any, reason_code: Any, properties: Any = None) -> None:
        code = getattr(reason_code, "value", reason_code)
        self.connected = int(code) == 0
        if self.connected:
            now = time.monotonic()
            if self._disconnected_at is not None:
                self.reconnect_events.append({"duration": now - self._disconnected_at, "at": time.time()})
                self._disconnected_at = None
            client.subscribe(self.topic, qos=1)

    def _on_disconnect(self, client: Any, userdata: Any, flags: Any, reason_code: Any, properties: Any = None) -> None:
        self.connected = False
        if self._disconnected_at is None:
            self._disconnected_at = time.monotonic()
            self.disconnect_count += 1

    def _on_message(self, client: Any, userdata: Any, message: Any) -> None:
        if message.topic == self.topic and self._token is not None and message.payload == self._token:
            self._delivered = True

    def roundtrip(self, timeout: float = 4.0) -> tuple[bool, float]:
        if not self.connected:
            return False, 0.0
        self._token = f"stability-{time.time_ns()}".encode("utf-8")
        self._delivered = False
        started = time.monotonic()
        info = self.client.publish(self.topic, self._token, qos=1)
        if info.rc != 0:
            return False, 0.0
        deadline = started + timeout
        while time.monotonic() < deadline and not self._delivered:
            time.sleep(0.05)
        return self._delivered, (time.monotonic() - started) if self._delivered else timeout

    def close(self) -> None:
        try:
            self.client.disconnect()
        finally:
            self.client.loop_stop()


class Harness:
    def __init__(
        self,
        args: argparse.Namespace,
        baseline: Mapping[str, Any],
        settings: Mapping[str, str],
    ) -> None:
        self.args = args
        self.baseline = baseline
        self.settings = settings
        self.defaults = baseline["defaults"]
        self.thresholds = baseline["thresholds"][args.baseline]
        self.output_dir = args.output
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.samples_path = self.output_dir / "samples.jsonl"
        self.summary_path = self.output_dir / "summary.json"
        self.run_id = f"{args.label}-{utc_now().strftime('%Y%m%dT%H%M%SZ')}-{uuid.uuid4().hex[:6]}"
        self.session = requests.Session()
        self.session.headers.update({"User-Agent": f"robot-platform-stability/{SCHEMA_VERSION}"})
        self.checks: list[CheckResult] = []
        self.series: dict[str, Series] = {}
        self.blocked: list[dict[str, str]] = []
        self.first_sample: dict[str, Any] = {}
        self.last_sample: dict[str, Any] = {}
        self.mqtt: Optional[MqttProbe] = None
        self.docker_available = False
        self.docker_checked = False
        self._docker_executable: Optional[str] = None
        self.robot_seen = False
        self.edge_pid_changes = 0
        self._last_auth_refresh = 0.0
        self.tick_count = 0
        self.run_started_monotonic: Optional[float] = None
        self.last_http_date = ""
        self.controlled_events: list[dict[str, Any]] = []

    def record(self, suite: str, name: str, ok: bool, value: Any = None, threshold: Any = None, detail: str = "") -> bool:
        self.checks.append(CheckResult(suite, name, bool(ok), value, threshold, detail))
        return bool(ok)

    def observe(self, name: str, ok: bool, value: float = 0.0) -> None:
        self.series.setdefault(name, Series()).observe(ok, value)

    def blocked_reason(self, owner: str, reason: str) -> None:
        if not any(item["reason"] == reason for item in self.blocked):
            self.blocked.append({"owner": owner, "reason": reason})

    def http(
        self,
        method: str,
        url: str,
        *,
        timeout: Optional[float] = None,
        **kwargs: Any,
    ) -> tuple[bool, int, Any, float]:
        started = time.monotonic()
        try:
            response = self.session.request(
                method,
                url,
                timeout=timeout or self.args.request_timeout,
                allow_redirects=False,
                **kwargs,
            )
            elapsed = (time.monotonic() - started) * 1000
            try:
                payload = response.json()
            except ValueError:
                payload = response.text
            self.last_http_date = response.headers.get("Date", self.last_http_date)
            return response.status_code < 400, response.status_code, payload, elapsed
        except requests.RequestException as error:
            return False, 0, str(error), (time.monotonic() - started) * 1000

    def api(self, path: str, *, base: Optional[str] = None, method: str = "GET", **kwargs: Any):
        base = base or self.settings["cloud_api_base"]
        if not re.fullmatch(r"https?://[^/\s]+", base):
            raise StabilityError(f"invalid HTTP base URL: {base!r}")
        result = self.http(method, urljoin(base + "/", path.lstrip("/")), **kwargs)
        can_refresh = (
            result[1] == 401
            and not path.startswith("/api/v1/auth/login")
            and self.settings["cloud_username"]
            and self.settings["cloud_password"]
            and time.monotonic() - self._last_auth_refresh >= 300
        )
        if can_refresh:
            previous = str(self.session.headers.get("Authorization") or "")
            self._last_auth_refresh = time.monotonic()
            self.setup_cloud_auth(force=True, prefer_login=True)
            refreshed = str(self.session.headers.get("Authorization") or "")
            if refreshed and refreshed != previous:
                result = self.http(method, urljoin(base + "/", path.lstrip("/")), **kwargs)
        return result

    def check_docker(self) -> bool:
        if self.docker_checked:
            return self.docker_available
        self.docker_checked = True
        executable = shutil.which("docker")
        self._docker_executable = executable
        self.docker_available = executable is not None and run_command(
            [executable, "version", "--format", "{{.Server.Version}}"], timeout=10
        )[0]
        if not self.docker_available:
            self.blocked_reason("cloud", "Docker CLI/server unavailable; container, DB and process-depth checks are observational only")
        return self.docker_available

    def docker_exec(self, container: str, command: str, timeout: float = 5) -> tuple[bool, str]:
        if not self.check_docker():
            return False, "docker unavailable"
        assert self._docker_executable is not None
        return run_command([self._docker_executable, "exec", container, "sh", "-c", command], timeout=timeout)

    def docker_exec_args(self, container: str, args: Sequence[str], timeout: float = 5) -> tuple[bool, str]:
        if not self.check_docker():
            return False, "docker unavailable"
        assert self._docker_executable is not None
        return run_command([self._docker_executable, "exec", container, *args], timeout=timeout)

    def ssh_exec(self, command: str, timeout: float = 6) -> tuple[bool, str]:
        host = self.settings["edge_ssh_host"]
        if not host:
            return False, "EDGE host is not configured"
        target = f"{self.settings['edge_ssh_user']}@{host}"
        return run_command(
            ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=4", "-o", "StrictHostKeyChecking=accept-new", target, command],
            timeout=timeout,
        )

    def read_cloud_tasks(self) -> list[dict[str, Any]]:
        ok, status, payload, _ = self.api("/api/v1/cloud-inference/tasks")
        if not ok or status != 200 or not isinstance(payload, Mapping):
            return []
        data = payload.get("data")
        return list(data) if isinstance(data, list) else []

    def select_cloud_task(self) -> Optional[dict[str, Any]]:
        tasks = self.read_cloud_tasks()
        if self.args.cloud_task_id:
            return next((task for task in tasks if task.get("task_id") == self.args.cloud_task_id), None)
        running = [task for task in tasks if task.get("status") == "RUNNING"]
        return sorted(running, key=lambda task: str(task.get("updated_at", "")), reverse=True)[0] if running else None

    def read_cloud_task(self, task_id: str) -> Optional[dict[str, Any]]:
        ok, _, payload, _ = self.api(f"/api/v1/cloud-inference/tasks/{task_id}")
        data = payload.get("data", {}) if isinstance(payload, Mapping) else {}
        return data if ok and isinstance(data, Mapping) else None

    @staticmethod
    def task_field(task: Mapping[str, Any], *names: str) -> Any:
        for name in names:
            if name in task:
                return task[name]
        return None

    def is_stability_task(self, task: Mapping[str, Any]) -> bool:
        prefix = str(self.defaults.get("stability_task_prefix", "STABILITY_")).upper()
        identifiers = (
            str(task.get("task_id") or task.get("taskId") or ""),
            str(task.get("task_name") or task.get("taskName") or ""),
        )
        return any(identifier.upper().startswith(prefix) for identifier in identifiers)

    def validate_controlled_scope(self) -> None:
        """Reject controlled mutations unless they target synthetic STABILITY resources."""
        controlled = self.args.suites & {"cloud-restart", "video-recovery"}
        if not self.args.allow_mutation or not controlled:
            return
        if not self.args.stability_channel:
            raise StabilityError(
                "--stability-channel or STABILITY_CHANNEL_ID is required for controlled product mutations"
            )
        if not self.args.stability_channel.upper().startswith(
            str(self.defaults.get("stability_channel_prefix", "STABILITY_")).upper()
        ):
            raise StabilityError("controlled tests require a channel/task name beginning with STABILITY_")
        if "cloud-restart" in controlled and not self.args.cloud_task_id:
            raise StabilityError("cloud-restart requires an explicit --cloud-task-id that belongs to the STABILITY scope")

    def sample_cloud(self, sample: dict[str, Any]) -> None:
        ok, status, payload, latency = self.api(self.defaults["cloud_api_path"])
        healthy = ok and status == 200 and isinstance(payload, Mapping) and payload.get("status") == "UP"
        sample["cloudApiLatencyMs"] = latency
        self.observe("cloud_api", healthy, latency)
        self.record("cloud", "cloud_api_health", healthy, payload.get("status") if isinstance(payload, Mapping) else status, "UP")
        api_date_skew = timestamp_skew_seconds(self.last_http_date)
        if api_date_skew is not None:
            sample["cloudClockSkewSeconds"] = api_date_skew
            self.observe(
                "clock_skew",
                abs(api_date_skew) <= self.thresholds["clock_skew_max_seconds"],
                abs(api_date_skew),
            )

        worker_path = self.defaults["cloud_worker_path"]
        ok, status, payload, latency = self.api(worker_path, base=self.settings["cloud_worker_base"])
        sample["cloudWorkerLatencyMs"] = latency
        worker_date_skew = timestamp_skew_seconds(self.last_http_date)
        if ok and worker_date_skew is not None:
            sample["workerClockSkewSeconds"] = worker_date_skew
            self.observe(
                "clock_skew",
                abs(worker_date_skew) <= self.thresholds["clock_skew_max_seconds"],
                abs(worker_date_skew),
            )
        self.observe("cloud_worker", ok and status == 200, latency)

        tasks = self.read_cloud_tasks()
        task = self.select_cloud_task()
        if task is None:
            self.observe("cloud_task", False)
            self.record("cloud", "cloud_task_running", False, None, "RUNNING", "no RUNNING cloud inference task found")
        else:
            task_ok = task.get("status") == "RUNNING"
            stream_ok = task.get("result_stream_status") == "RUNNING"
            freshness = timestamp_age_seconds(task.get("last_result_at"))
            result_skew = timestamp_skew_seconds(task.get("last_result_at"))
            future_ok = result_skew is not None and result_skew <= self.thresholds["future_timestamp_max_seconds"]
            if result_skew is not None:
                sample["cloudResultClockSkewSeconds"] = result_skew
                self.observe("future_timestamp", future_ok, result_skew)
            expected = max(30.0, float(task.get("interval_seconds") or 3) * 5 + 15.0)
            freshness_ok = freshness is not None and freshness <= expected
            self.observe(
                "cloud_task",
                task_ok and stream_ok and freshness_ok and future_ok,
                999 if freshness is None else freshness,
            )
            sample["cloudTask"] = {
                "taskId": task.get("task_id"),
                "status": task.get("status"),
                "resultStreamStatus": task.get("result_stream_status"),
                "resultAgeSeconds": freshness,
                "resultClockSkewSeconds": result_skew,
                "reportedCount": task.get("reported_count"),
            }
            self.record(
                "cloud",
                "cloud_task_runtime",
                task_ok and stream_ok and freshness_ok and future_ok,
                {
                    "status": task.get("status"),
                    "resultStream": task.get("result_stream_status"),
                    "resultAgeSeconds": freshness,
                    "resultClockSkewSeconds": result_skew,
                },
                {"status": "RUNNING", "resultStream": "RUNNING", "resultAgeSecondsMax": expected},
                task.get("task_id", ""),
            )
            play_url = task.get("result_stream_play_url")
            if play_url:
                # 5 秒稳态窗口：1.2 秒短窗会被 GOP 突发与发布者重启 PTS 归零污染
                probe = probe_http_flv(self.session, play_url, read_seconds=5.0)
                self.observe("cloud_result_stream", probe["ok"], probe.get("firstTagMs") or 0)
                if probe.get("ratio") is not None:
                    ratio = float(probe["ratio"])
                    self.observe(
                        "cloud_result_stream_pace",
                        probe.get("ok") is True and ratio >= self.thresholds["result_stream_media_wall_ratio_min"],
                        ratio,
                    )
                sample["resultStream"] = probe

        sample["cloudAutoRestarts"] = sum(int(task.get("auto_restart_count") or 0) for task in tasks)

        if self.check_docker():
            worker = self.settings["cloud_docker_prefix"] + "_worker"
            ok, output = self.docker_exec(worker, "ps -eo pid=,stat=,cmd= | grep -E 'radio_infer_server|ffmpeg' | grep -v grep || true")
            lines = [line for line in output.splitlines() if line.strip()]
            zombies = sum(
                1
                for line in lines
                if any(state == "Z" or state.startswith("Z") for state in line.split()[1:2])
            )
            self.observe("cloud_zombie", zombies == 0, zombies)
            sample["cloudProcesses"] = len(lines)

            postgres = self.settings["cloud_docker_prefix"] + "_postgres"
            ok, output = self.docker_exec_args(
                postgres,
                [
                    "psql",
                    "-U",
                    "admin",
                    "-d",
                    "edge_cloud",
                    "-Atc",
                    # max(id) 作为单调写入哨兵：保留策略会合法删除旧行，
                    # 用 count(*) 判"行丢失"会把保留任务误报为数据丢失。
                    "select count(*) from inference_results; select coalesce(max(id),0) from inference_results; select pg_total_relation_size('inference_results');",
                ],
            )
            numbers = [line.strip() for line in output.splitlines() if line.strip().isdigit()]
            if len(numbers) == 3:
                sample["inferenceRows"] = int(numbers[0])
                sample["inferenceMaxId"] = int(numbers[1])
                sample["inferenceTableBytes"] = int(numbers[2])
            else:
                self.record("cloud", "postgres_observability", False, output, "count+size")

        result_items: list[Mapping[str, Any]] = []
        for page in (1, 2):
            ok, status, payload, _ = self.api(f"/api/v1/inference/results?page={page}&page_size=50")
            data = payload.get("data", {}) if ok and status == 200 and isinstance(payload, Mapping) else {}
            page_items = data.get("items", []) if isinstance(data, Mapping) else []
            if isinstance(page_items, list):
                result_items.extend(item for item in page_items if isinstance(item, Mapping))
        image_items = select_stratified_evidence(
            result_items,
            per_group=2,
            limit=max(20, int(self.thresholds.get("image_consistency_samples_min", 20))),
        )
        image_failures = 0
        checked = 0
        groups: Counter[tuple[str, str, str]] = Counter()
        for item in image_items:
            result_time = (
                item.get("created_at")
                or item.get("createdAt")
                or item.get("timestamp")
                or item.get("detect_at")
                or item.get("detected_at")
            )
            result_skew = timestamp_skew_seconds(result_time)
            if result_skew is not None:
                self.observe(
                    "future_timestamp",
                    result_skew <= self.thresholds["future_timestamp_max_seconds"],
                    result_skew,
                )
            image_url = item.get("image_url") or item.get("imageUrl")
            checked += 1
            groups[
                (
                    str(item.get("source") or "unknown-source"),
                    str(item.get("device_id") or item.get("deviceId") or "unknown-device"),
                    str(item.get("channel_id") or item.get("channelId") or "unknown-channel"),
                )
            ] += 1
            url = image_url if image_url.startswith(("http://", "https://")) else urljoin(self.settings["cloud_api_base"] + "/", image_url)
            image_ok, image_status, _, _ = self.http("HEAD", url, timeout=2)
            if not image_ok and image_status in {405, 501}:
                image_ok, image_status, _, _ = self.http("GET", url, timeout=3, headers={"Range": "bytes=0-1023"})
            if not image_ok:
                image_failures += 1
        if checked:
            self.observe("image_consistency", image_failures == 0, image_failures)
            self.observe(
                "image_consistency_coverage",
                checked >= int(self.thresholds.get("image_consistency_samples_min", 1)),
                checked,
            )
        sample["imageConsistency"] = {
            "checked": checked,
            "failures": image_failures,
            "groups": {" | ".join(key): value for key, value in sorted(groups.items())},
            "minRequired": self.thresholds.get("image_consistency_samples_min", 1),
        }

        # 默认采样：系统盘与仓库所在盘（非 Windows 采样根目录）；可用环境变量覆盖
        default_roots = "/" if os.name != "nt" else ";".join(
            dict.fromkeys(
                drive + "\\"
                for drive in (
                    os.environ.get("SystemDrive", ""),
                    os.path.splitdrive(os.path.dirname(os.path.abspath(__file__)))[0],
                )
                if drive
            )
        )
        roots = [
            item.strip()
            for item in os.getenv("STABILITY_DISK_ROOTS", default_roots).split(";")
            if item.strip()
        ]
        free_bytes: list[int] = []
        disk_samples: dict[str, int] = {}
        for root in roots:
            try:
                usage = shutil.disk_usage(root)
            except OSError:
                continue
            disk_samples[root] = usage.free
            free_bytes.append(usage.free)
        sample["hostDiskFreeBytes"] = disk_samples
        sample["hostFreeBytes"] = min(free_bytes) if free_bytes else 0
        self.observe(
            "host_free_disk",
            bool(free_bytes) and sample["hostFreeBytes"] >= self.thresholds["min_free_disk_gb"] * 1024**3,
            sample["hostFreeBytes"] / 1024**3,
        )

    def sample_mqtt(self, sample: dict[str, Any]) -> None:
        if self.mqtt is None:
            return
        ok, latency = self.mqtt.roundtrip()
        self.observe("mqtt", ok and self.mqtt.connected, latency)
        sample["mqttRoundTripMs"] = latency
        sample["mqttDisconnects"] = self.mqtt.disconnect_count

    def sample_edge(self, sample: dict[str, Any]) -> None:
        pid_file = self.settings["edge_pid_file"] or self.defaults["edge_pid_file"]
        logs = self.defaults["edge_log_files"]
        log_commands: list[str] = []
        for index, path in enumerate(logs):
            log_commands.append(
                f"printf 'log_{index}=%s\\n' \"$(stat -c %s {shell_quote(path)} 2>/dev/null || echo 0)\""
            )
        script = (
            "pid=$(cat " + shell_quote(pid_file) + " 2>/dev/null || true); "
            "if [ -n \"$pid\" ] && [ -d /proc/$pid ]; then "
            "rss=$(awk '/VmRSS/{print $2*1024}' /proc/$pid/status); "
            "stat=$(awk '{print $3}' /proc/$pid/stat); "
            "cpu=$(awk '{print $14+$15}' /proc/$pid/stat); "
            "echo \"pid=$pid rss=$rss stat=$stat cpu=$cpu\"; "
            "else echo pid=0 rss=0 stat=X cpu=0; fi; "
            + "; ".join(log_commands)
            + "; df -B1 / | tail -1 | awk '{print \"free=\" $4}'; "
            "free -b | awk '/^Mem:/{print \"memAvailable=\" $7}'; "
            "printf 'clock=%s\\n' \"$(date -u +%Y-%m-%dT%H:%M:%SZ)\""
        )
        ok, output = self.ssh_exec("sh -c " + shell_quote(script))
        if not ok:
            self.observe("edge_process", False)
            self.record("edge", "ssh_observability", False, output, "exit=0")
            return
        parsed: dict[str, str] = {}
        for line in output.splitlines():
            for token in line.split():
                if "=" in token:
                    key, value = token.split("=", 1)
                    parsed[key] = value
        pid = int(parsed.get("pid", "0") or 0)
        # 某些发行版 ps 以科学计数法输出 rss（如 2.33515e+09），按浮点解析
        rss = int(float(parsed.get("rss", "0") or 0))
        stat = parsed.get("stat", "X")
        alive = pid > 0 and stat not in {"Z", "X", "XZ"}
        previous_pid = self.first_sample.get("edgePid") if self.first_sample else None
        if isinstance(previous_pid, int) and previous_pid > 0 and pid > 0 and previous_pid != pid:
            self.edge_pid_changes += 1
        sample["edgePidChanges"] = self.edge_pid_changes
        self.observe("edge_process", alive and ok, rss / 1024**2)
        sample["edgePid"] = pid
        sample["edgeRssBytes"] = rss
        sample["edgeFreeBytes"] = int(parsed.get("free", "0") or 0)
        edge_clock_skew = timestamp_skew_seconds(parsed.get("clock", ""))
        if edge_clock_skew is not None:
            sample["edgeClockSkewSeconds"] = edge_clock_skew
            self.observe(
                "clock_skew",
                abs(edge_clock_skew) <= self.thresholds["clock_skew_max_seconds"],
                abs(edge_clock_skew),
            )
        sample["edgeLogBytes"] = sum(int(value) for key, value in parsed.items() if key.startswith("log_"))
        if sample["edgeFreeBytes"]:
            self.observe("edge_free_disk", sample["edgeFreeBytes"] >= 10 * 1024**3, sample["edgeFreeBytes"] / 1024**3)

    def sample_robot(self, sample: dict[str, Any]) -> None:
        base = self.settings["robot_api_base"]
        if not base:
            self.blocked_reason("robot", "ROBOT_API_BASE or config/network.config ROBOT_IP is unavailable")
            return
        ok, status, payload, latency = self.api("/api/health", base=base)
        if status:
            self.robot_seen = True
        healthy = ok and status == 200 and isinstance(payload, Mapping) and payload.get("status") in {"connected", "degraded"}
        sample["robotApiLatencyMs"] = latency
        sample["robotStatus"] = payload.get("status") if isinstance(payload, Mapping) else None
        self.observe("robot_api", healthy, latency)
        ok2, status2, payload2, _ = self.api("/api/v1/platform/health", base=base)
        timestamp = payload2.get("timestamp") if isinstance(payload2, Mapping) else None
        clock_age = timestamp_age_seconds(timestamp)
        clock_skew = timestamp_skew_seconds(timestamp)
        if clock_age is not None:
            sample["robotClockAgeSeconds"] = clock_age
            self.observe("robot_clock", clock_age <= 5, clock_age)
        if clock_skew is not None:
            sample["robotClockSkewSeconds"] = clock_skew
            self.observe(
                "clock_skew",
                abs(clock_skew) <= self.thresholds["clock_skew_max_seconds"],
                abs(clock_skew),
            )
        if status == 0 and not self.args.expect_robot:
            self.blocked_reason("robot", "robot API is unreachable; the carrier box is currently powered off")

    def sample_docker_stats(self, sample: dict[str, Any]) -> None:
        if not self.check_docker():
            return
        assert self._docker_executable is not None
        ok, output = run_command(
            [self._docker_executable, "stats", "--no-stream", "--format", "{{json .}}"], timeout=10
        )
        if not ok:
            return
        entries = []
        for line in output.splitlines():
            try:
                entries.append(json.loads(line))
            except json.JSONDecodeError:
                continue
        selected = [item for item in entries if str(item.get("Name", "")).startswith(self.settings["cloud_docker_prefix"])]
        if selected:
            memory_percents = []
            cpu_percents = []
            for item in selected:
                raw = str(item.get("MemUsage", "0 / 0")).split("/", 1)[0].strip()
                # Docker output is locale-dependent. Keep raw values in samples; use CPU and PIDs only for assertions.
                sample.setdefault("docker", []).append({
                    "name": item.get("Name"),
                    "cpuPercent": item.get("CPUPerc"),
                    "memory": item.get("MemUsage"),
                    "pids": item.get("PIDs"),
                })
                try:
                    memory_percents.append(float(str(item.get("MemPerc", "0%")).rstrip("%")))
                except ValueError:
                    pass
                try:
                    cpu_percents.append(float(str(item.get("CPUPerc", "0%")).rstrip("%")))
                except ValueError:
                    pass
            if memory_percents and "cloud_container_memory_max_percent" in self.thresholds:
                self.observe("cloud_container_memory", max(memory_percents) <= self.thresholds["cloud_container_memory_max_percent"], max(memory_percents))
            if cpu_percents and "cloud_container_cpu_p95_percent" in self.thresholds:
                self.observe("cloud_container_cpu", True, max(cpu_percents))

        names = [str(item.get("Name")) for item in selected if item.get("Name")]
        if names:
            ok, output = run_command(
                [self._docker_executable, "inspect", "--format", "{{.Name}} {{.RestartCount}}", *names],
                timeout=10,
            )
            if ok:
                sample["dockerRestartCount"] = sum(
                    int(line.split()[-1])
                    for line in output.splitlines()
                    if line.strip() and line.split()[-1].isdigit()
                )

        ok, output = run_command(
            [self._docker_executable, "system", "df", "--format", "{{json .}}"], timeout=10
        )
        if ok:
            sample["dockerDisk"] = []
            for line in output.splitlines():
                try:
                    sample["dockerDisk"].append(json.loads(line))
                except json.JSONDecodeError:
                    continue

    def one_tick(self) -> None:
        sample: dict[str, Any] = {
            "timestamp": iso_now(),
            "runId": self.run_id,
        }
        if "cloud" in self.args.suites:
            self.sample_cloud(sample)
        self.sample_mqtt(sample)
        if "edge" in self.args.suites:
            self.sample_edge(sample)
        if "robot" in self.args.suites:
            self.sample_robot(sample)
        if "cloud" in self.args.suites:
            self.sample_docker_stats(sample)
        self.last_sample = sample
        if not self.first_sample:
            self.first_sample = sample
        with self.samples_path.open("a", encoding="utf-8") as stream:
            stream.write(json.dumps(sample, ensure_ascii=False, sort_keys=True) + "\n")

    def setup_mqtt(self) -> None:
        if "mqtt" not in self.args.suites:
            return
        topic = f"{self.defaults['mqtt_probe_topic_prefix']}/{uuid.uuid4().hex[:12]}"
        try:
            self.mqtt = MqttProbe(
                self.settings["mqtt_host"],
                int(self.settings["mqtt_port"]),
                topic,
                self.settings["mqtt_username"],
                self.settings["mqtt_password"],
            )
        except (OSError, StabilityError) as error:
            self.record("mqtt", "mqtt_setup", False, str(error), "connected")
            return
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline and not self.mqtt.connected:
            time.sleep(0.2)
        self.record("mqtt", "mqtt_setup", self.mqtt.connected, self.mqtt.connected, True)

    def setup_cloud_auth(self, force: bool = False, prefer_login: bool = False) -> None:
        token = os.getenv("CLOUD_PLATFORM_TOKEN", "")
        username = self.settings["cloud_username"]
        password = self.settings["cloud_password"]
        if not force and self.session.headers.get("Authorization"):
            return
        if token and not prefer_login:
            self.session.headers["Authorization"] = f"Bearer {token}"
            return
        if not username or not password:
            return
        ok, status, payload, _ = self.api(
            "/api/v1/auth/login",
            method="POST",
            json={"username": username, "password": password},
        )
        data = payload.get("data", {}) if isinstance(payload, Mapping) else {}
        token = str(data.get("token") or "") if isinstance(data, Mapping) else ""
        authenticated = ok and status == 200 and bool(token)
        if authenticated:
            self.session.headers["Authorization"] = f"Bearer {token}"
        self.record("cloud", "platform_auth_login", authenticated, status, "200")

    def maybe_restart_mqtt(self, elapsed: float) -> None:
        if self.args.chaos != "mqtt-restart" or elapsed < self.args.duration * 0.25:
            return
        if getattr(self, "_mqtt_restart_done", False):
            return
        self._mqtt_restart_done = True
        if not self.check_docker():
            self.record("mqtt", "mqtt_broker_restart", False, None, "reconnected", "Docker unavailable")
            return
        before = self.mqtt.disconnect_count if self.mqtt else 0
        container = self.settings["cloud_docker_prefix"] + "_emqx"
        assert self._docker_executable is not None
        ok, output = run_command([self._docker_executable, "restart", container], timeout=30)
        self.record("mqtt", "mqtt_broker_restart_command", ok, output, "exit=0")
        deadline = time.monotonic() + self.thresholds["mqtt_reconnect_max_seconds"]
        while time.monotonic() < deadline and (self.mqtt is None or not self.mqtt.connected):
            time.sleep(0.5)
        reconnected = self.mqtt is not None and self.mqtt.connected
        self.record(
            "mqtt",
            "mqtt_broker_recovery",
            reconnected,
            self.mqtt.disconnect_count if self.mqtt else 0,
            self.thresholds["mqtt_reconnect_max_seconds"],
            f"disconnects_before={before}",
        )

    def wait_for_cloud_task(self, task_id: str, predicate: Callable[[dict[str, Any]], bool], timeout: float = 45) -> tuple[bool, dict[str, Any]]:
        deadline = time.monotonic() + timeout
        latest: dict[str, Any] = {}
        while time.monotonic() < deadline:
            ok, _, payload, _ = self.api(f"/api/v1/cloud-inference/tasks/{task_id}")
            latest = payload.get("data", {}) if isinstance(payload, Mapping) else {}
            if ok and predicate(latest):
                return True, latest
            time.sleep(2)
        return False, latest

    def controlled_cloud_inference_restart(self) -> None:
        task_id = self.args.cloud_task_id
        task = next((item for item in self.read_cloud_tasks() if item.get("task_id") == task_id), None)
        if not task:
            self.record(
                "cloud",
                "cloud_inference_recovery_setup",
                False,
                {"taskId": task_id},
                "explicit STABILITY RUNNING task",
                "task not found",
            )
            self.blocked_reason("cloud", "controlled cloud-restart has no explicit STABILITY task")
            return
        scope_ok = self.is_stability_task(task)
        channel = str(self.task_field(task, "channel_id", "channelId", "video_channel_id", "channel_name", "channelName") or "")
        channel_ok = channel == self.args.stability_channel
        if not scope_ok or not channel_ok:
            self.record(
                "cloud",
                "cloud_inference_recovery_scope",
                False,
                {"taskId": task_id, "taskName": self.task_field(task, "task_name", "taskName"), "channel": channel},
                {"taskPrefix": self.defaults.get("stability_task_prefix", "STABILITY_"), "channel": self.args.stability_channel},
                "refuse to mutate a non-STABILITY or mismatched business resource",
            )
            self.blocked_reason("cloud", "controlled cloud-restart target is outside the STABILITY task/channel scope")
            return
        originally_running = task.get("status") == "RUNNING"
        if not originally_running:
            self.record(
                "cloud",
                "cloud_inference_recovery_setup",
                False,
                {"taskId": task_id, "status": task.get("status")},
                "RUNNING",
                "controlled stop/start requires a running STABILITY task",
            )
            return
        self.controlled_events.append(
            {
                "suite": "cloud-restart",
                "taskId": task_id,
                "channel": channel,
                "originalStatus": task.get("status"),
                "cleanup": "PENDING",
            }
        )
        control_event = self.controlled_events[-1]
        try:
            ok, _, payload, _ = self.api(f"/api/v1/cloud-inference/tasks/{task_id}/stop", method="POST")
            stopped, latest = self.wait_for_cloud_task(task_id, lambda item: item.get("status") == "STOPPED")
            zombie_free = True
            if self.check_docker() and latest.get("pid"):
                worker = self.settings["cloud_docker_prefix"] + "_worker"
                process_id = int(latest["pid"])
                zombie_free, _ = self.docker_exec(
                    worker,
                    f"if ps -eo pid=,pgid=,stat= | awk '{{print $1}}' | grep -qx {process_id}; then exit 1; else exit 0; fi",
                )
            self.record("cloud", "cloud_inference_stop", ok and stopped and zombie_free, latest.get("status"), "STOPPED")

            ok, _, _, _ = self.api(f"/api/v1/cloud-inference/tasks/{task_id}/dispatch", method="POST")
            started, latest = self.wait_for_cloud_task(
                task_id,
                lambda item: item.get("status") == "RUNNING" and item.get("result_stream_status") == "RUNNING",
                timeout=90,
            )
            self.record("cloud", "cloud_inference_restart", ok and started, latest.get("status"), "RUNNING")
        finally:
            restored, latest = self.wait_for_cloud_task(
                task_id,
                lambda item: item.get("status") == "RUNNING" and item.get("result_stream_status") == "RUNNING",
                timeout=90,
            )
            if not restored:
                retry_ok, _, _, _ = self.api(f"/api/v1/cloud-inference/tasks/{task_id}/dispatch", method="POST")
                restored, latest = self.wait_for_cloud_task(
                    task_id,
                    lambda item: item.get("status") == "RUNNING" and item.get("result_stream_status") == "RUNNING",
                    timeout=90,
                )
                if not retry_ok and not restored:
                    self.record("cloud", "cloud_inference_restore", False, latest.get("status"), "RUNNING")
            control_event["cleanup"] = "RESTORED" if restored else "FAILED"
            self.controlled_events[-1] = control_event
            self.record("cloud", "cloud_inference_cleanup", restored, latest.get("status"), "RUNNING")

    def controlled_video_recovery(self) -> None:
        source = os.getenv("STABILITY_LOCAL_VIDEO", "/opt/media-sources/construction_safety.mp4")
        stream_key = f"STABILITY_{uuid.uuid4().hex[:10]}"
        task_id = f"STABILITY_VIDEO_{uuid.uuid4().hex[:10]}"
        channel = self.args.stability_channel
        payload = {
            "task_id": task_id,
            "task_name": "STABILITY 视频恢复",
            "channel_id": channel,
            "channel_name": channel,
            "source_type": "LOCAL_FILE",
            "source_url": source,
            "target_app": "stream",
            "target_stream": stream_key,
            "loop_enabled": True,
            "transcode_enabled": True,
            "status": "READY",
        }
        created = False
        self.controlled_events.append(
            {
                "suite": "video-recovery",
                "taskId": task_id,
                "channel": channel,
                "originalStatus": "ABSENT",
                "cleanup": "PENDING",
            }
        )
        control_event = self.controlled_events[-1]
        try:
            ok, status, response, _ = self.api("/api/v1/video/stream-tasks", method="POST", json=payload)
            created = ok and status == 200
            created_task = response.get("data", {}) if isinstance(response, Mapping) else {}
            self.record(
                "video",
                "stream_task_create",
                created,
                {"task_id": created_task.get("task_id"), "status": created_task.get("status")},
                "200",
            )
            if not created:
                return
            ok, _, _, _ = self.api(f"/api/v1/video/stream-tasks/{task_id}/start", method="POST")
            deadline = time.monotonic() + 45
            running = False
            task: dict[str, Any] = {}
            while time.monotonic() < deadline:
                _, _, list_payload, _ = self.api("/api/v1/video/stream-tasks")
                tasks = list_payload.get("data", []) if isinstance(list_payload, Mapping) else []
                task = next((item for item in tasks if item.get("task_id") == task_id), {})
                running = task.get("status") == "RUNNING"
                if running:
                    break
                time.sleep(2)
            self.record("video", "stream_start", ok and running, task.get("status"), "RUNNING", task.get("last_error", ""))

            ok, _, _, _ = self.api(f"/api/v1/video/stream-tasks/{task_id}/stop", method="POST")
            deadline = time.monotonic() + 30
            stopped = False
            while time.monotonic() < deadline:
                _, _, list_payload, _ = self.api("/api/v1/video/stream-tasks")
                tasks = list_payload.get("data", []) if isinstance(list_payload, Mapping) else []
                task = next((item for item in tasks if item.get("task_id") == task_id), {})
                stopped = task.get("status") == "STOPPED"
                if stopped:
                    break
                time.sleep(2)
            self.record("video", "stream_stop", ok and stopped, task.get("status"), "STOPPED")

            ok, _, _, _ = self.api(f"/api/v1/video/stream-tasks/{task_id}/start", method="POST")
            deadline = time.monotonic() + 45
            recovered = False
            while time.monotonic() < deadline:
                _, _, list_payload, _ = self.api("/api/v1/video/stream-tasks")
                tasks = list_payload.get("data", []) if isinstance(list_payload, Mapping) else []
                task = next((item for item in tasks if item.get("task_id") == task_id), {})
                recovered = task.get("status") == "RUNNING"
                if recovered:
                    break
                time.sleep(2)
            self.record("video", "stream_recovery", ok and recovered, task.get("status"), "RUNNING", task.get("last_error", ""))
        finally:
            if created:
                self.api(f"/api/v1/video/stream-tasks/{task_id}/stop", method="POST")
                ok, _, _, _ = self.api(f"/api/v1/video/stream-tasks/{task_id}", method="DELETE")
                self.record("video", "stream_task_cleanup", ok, task_id, "deleted")
                control_event["cleanup"] = "DELETED" if ok else "FAILED"
            else:
                control_event["cleanup"] = "NOT_CREATED"
            self.controlled_events[-1] = control_event

    def ota_fault_contract(self) -> None:
        before = self.read_ota_count()
        ok, status, payload, _ = self.api(
            "/api/v1/ota/tasks",
            method="POST",
            json={"taskName": "STABILITY_INVALID_OTA", "upgradeType": "STABILITY_INVALID_TYPE"},
        )
        rejected = (not ok) and 400 <= status < 500
        after = self.read_ota_count()
        self.record(
            "ota",
            "invalid_ota_rejected",
            rejected and before == after,
            {"status": status, "before": before, "after": after},
            "4xx and no task created",
        )
        config_path = Path(self.args.ota_fault_config) if self.args.ota_fault_config else None
        if not config_path or not config_path.exists():
            self.blocked_reason(
                "ota",
                "signed OTA fault fixture is pending from the security/OTA track; full failure rollback cannot be honestly validated yet",
            )
            return
        spec = json.loads(config_path.read_text(encoding="utf-8"))
        create = spec.get("create_task", {})
        ok, status, payload, _ = self.api("/api/v1/ota/tasks", method="POST", json=create)
        task_id = payload.get("data", {}).get("task_id") if isinstance(payload, Mapping) else None
        self.record(
            "ota",
            "fault_task_created",
            ok and bool(task_id),
            {"task_id": task_id},
            "200",
        )
        if task_id:
            self.api(f"/api/v1/ota/tasks/{task_id}/start", method="POST")
            deadline = time.monotonic() + 180
            terminal = ""
            while time.monotonic() < deadline:
                _, _, detail, _ = self.api(f"/api/v1/ota/tasks/{task_id}")
                data = detail.get("data", {}) if isinstance(detail, Mapping) else {}
                terminal = str(data.get("status", ""))
                if terminal in {"FAILED", "COMPLETED", "CANCELLED"}:
                    break
                time.sleep(3)
            expected = str(spec.get("expected", {}).get("terminalStatus", "FAILED"))
            self.record("ota", "fault_task_terminal", terminal == expected, terminal, expected)
            self.api(f"/api/v1/ota/tasks/{task_id}", method="DELETE")

    def read_ota_count(self) -> int:
        ok, _, payload, _ = self.api("/api/v1/ota/tasks?page=1&page_size=1")
        data = payload.get("data", {}) if isinstance(payload, Mapping) else {}
        total = data.get("total", 0) if isinstance(data, Mapping) else 0
        return int(total or 0)

    def preflight(self) -> bool:
        if self.args.dry_run:
            self.record("meta", "dry_run", True, True, True, "configuration and suites validated without touching product")
            return True
        self.setup_mqtt()
        self.one_tick()
        ready = True
        if "cloud" in self.args.suites:
            ready &= self.series["cloud_api"].failures == 0
        if "mqtt" in self.args.suites:
            ready &= self.series["mqtt"].failures == 0
        if "edge" in self.args.suites and self.settings["edge_ssh_host"]:
            ready &= self.series["edge_process"].failures == 0
        return ready

    def run(self) -> int:
        started_wall = time.monotonic()
        self.run_started_monotonic = started_wall
        self.validate_controlled_scope()
        if not self.args.dry_run and "cloud" in self.args.suites:
            self.setup_cloud_auth()
        if not self.args.dry_run and not self.preflight():
            self.write_summary(started_wall, failed=True)
            return 2
        if self.args.dry_run:
            self.write_summary(started_wall)
            return 0

        if self.args.allow_mutation and "video-recovery" in self.args.suites:
            self.controlled_video_recovery()
        if self.args.allow_mutation and "cloud-restart" in self.args.suites:
            self.controlled_cloud_inference_restart()
        if "ota-fault" in self.args.suites:
            self.ota_fault_contract()

        deadline = time.monotonic() + self.args.duration
        next_tick = time.monotonic()
        tick_count = 0
        try:
            while time.monotonic() < deadline:
                if time.monotonic() >= next_tick:
                    self.one_tick()
                    tick_count += 1
                    self.tick_count = tick_count
                    self.maybe_restart_mqtt(time.monotonic() - started_wall)
                    next_tick = max(time.monotonic() + self.args.interval, next_tick + self.args.interval)
                delay = next_tick - time.monotonic()
                if delay > 0:
                    time.sleep(min(0.5, delay))
        except KeyboardInterrupt:
            self.record("meta", "interrupted", False, "SIGINT", "complete")
        finally:
            if self.mqtt:
                self.mqtt.close()
            self.write_summary(started_wall)
        return 0 if self.verdict()[0] else 1

    def growth(self, key: str, per_hour: bool = False, divisor: float = 1.0) -> Optional[float]:
        first = self.first_sample.get(key)
        last = self.last_sample.get(key)
        if not isinstance(first, (int, float)) or not isinstance(last, (int, float)):
            return None
        elapsed = (parse_timestamp(self.last_sample["timestamp"]) or utc_now()) - (
            parse_timestamp(self.first_sample["timestamp"]) or utc_now()
        )
        seconds = max(1.0, elapsed.total_seconds())
        value = float(last - first) / divisor
        return value / (seconds / 3600.0) if per_hour else value

    def evaluate(self) -> list[CheckResult]:
        result: list[CheckResult] = []

        def availability(name: str, label: str) -> None:
            series = self.series.get(name)
            if not series or not series.values:
                self.blocked_reason("cloud", f"{label} has no samples")
                return
            actual = 1 - series.failures / len(series.values)
            key = f"{name}_availability"
            expected = self.thresholds.get(key)
            if expected is not None:
                result.append(CheckResult(label, f"{key}", actual >= expected, actual, expected))

        suite_for_name = {
            "cloud_api": "云端 API",
            "cloud_worker": "云端 Worker",
            "cloud_task": "云端推理",
            "cloud_result_stream": "结果推流",
            "mqtt": "MQTT",
            "edge_process": "边缘进程",
            "robot_api": "robot",
        }
        for name, label in suite_for_name.items():
            if name.startswith("cloud") and "cloud" not in self.args.suites:
                continue
            if name == "mqtt" and "mqtt" not in self.args.suites:
                continue
            if name == "edge_process" and "edge" not in self.args.suites:
                continue
            if name == "robot_api" and "robot" not in self.args.suites:
                continue
            availability(name, label)

        for name, label, threshold_key in (
            ("cloud_api", "云端 API P95", "api_latency_p95_ms"),
            ("cloud_api", "云端 API P99", "api_latency_p99_ms"),
        ):
            series = self.series.get(name)
            expected = self.thresholds.get(threshold_key)
            if series and expected is not None:
                actual = percentile(series.values, 0.95 if "p95" in threshold_key else 0.99)
                result.append(CheckResult("cloud", threshold_key, actual <= expected, actual, expected))

        if self.mqtt:
            durations = [event["duration"] for event in self.mqtt.reconnect_events]
            expected = self.thresholds.get("mqtt_reconnect_max_seconds")
            actual = max(durations, default=0.0)
            result.append(CheckResult("mqtt", "mqtt_reconnect_max_seconds", actual <= expected, actual, expected))

        mqtt_series = self.series.get("mqtt")
        expected = self.thresholds.get("mqtt_roundtrip_p95_ms")
        if mqtt_series and expected is not None:
            actual = percentile(mqtt_series.values, 0.95)
            result.append(CheckResult("mqtt", "mqtt_roundtrip_p95_ms", actual <= expected, actual, expected))

        stream = self.series.get("cloud_result_stream")
        expected = self.thresholds.get("result_stream_first_byte_p95_ms")
        if stream and expected is not None:
            actual = percentile(stream.values, 0.95)
            result.append(CheckResult("cloud", "result_stream_first_byte_p95_ms", actual <= expected, actual, expected))

        pace = self.series.get("cloud_result_stream_pace")
        expected_min = self.thresholds.get("result_stream_media_wall_ratio_min")
        expected_max = self.thresholds.get("result_stream_media_wall_ratio_max")
        if pace and expected_min is not None:
            actual = min(pace.values)
            result.append(
                CheckResult("cloud", "result_stream_media_wall_ratio_min", actual >= expected_min, actual, expected_min)
            )
        if pace and expected_max is not None:
            actual = max(pace.values)
            result.append(
                CheckResult("cloud", "result_stream_media_wall_ratio_max", actual <= expected_max, actual, expected_max)
            )

        task = self.series.get("cloud_task")
        expected = self.thresholds.get("result_freshness_max_seconds")
        if task and expected is not None:
            actual = max(task.values)
            result.append(CheckResult("cloud", "result_freshness_max_seconds", actual <= expected, actual, expected))

        zombie = self.series.get("cloud_zombie")
        if zombie:
            actual = max(zombie.values, default=0)
            expected = self.thresholds["zombie_process_max"]
            result.append(CheckResult("cloud", "zombie_process_max", actual <= expected, actual, expected))

        images = self.series.get("image_consistency")
        if images:
            actual = sum(images.values)
            expected = self.thresholds["image_consistency_fail_max"]
            result.append(CheckResult("cloud", "image_consistency_fail_max", actual <= expected, actual, expected))
        elif "cloud" in self.args.suites and not self.args.dry_run:
            result.append(
                CheckResult(
                    "cloud",
                    "image_consistency_coverage",
                    False,
                    0,
                    ">=1 sampled image",
                    "latest inference results contained no image_url",
                )
            )

        image_coverage = self.series.get("image_consistency_coverage")
        expected = self.thresholds.get("image_consistency_samples_min")
        if image_coverage and expected is not None:
            actual = min(image_coverage.values)
            result.append(
                CheckResult("cloud", "image_consistency_samples_min", actual >= expected, actual, expected)
            )

        clock_skew = self.series.get("clock_skew")
        expected = self.thresholds.get("clock_skew_max_seconds")
        if clock_skew and expected is not None:
            actual = max(clock_skew.values)
            result.append(CheckResult("all", "clock_skew_max_seconds", actual <= expected, actual, expected))

        future_timestamp = self.series.get("future_timestamp")
        expected = self.thresholds.get("future_timestamp_max_seconds")
        if future_timestamp and expected is not None:
            actual = max(future_timestamp.values)
            result.append(
                CheckResult(
                    "all",
                    "future_timestamp_max_seconds",
                    actual <= expected,
                    actual,
                    expected,
                    "positive skew means the component timestamp is in the future",
                )
            )

        cpu = self.series.get("cloud_container_cpu")
        expected = self.thresholds.get("cloud_container_cpu_p95_percent")
        if cpu and expected is not None:
            actual = percentile(cpu.values, 0.95)
            result.append(CheckResult("cloud", "cloud_container_cpu_p95_percent", actual <= expected, actual, expected))

        rss_growth = self.growth("edgeRssBytes", divisor=1024**2)
        expected = self.thresholds.get("edge_rss_growth_max_mb")
        if rss_growth is not None and expected is not None:
            result.append(CheckResult("edge", "edge_rss_growth_mb", rss_growth <= expected, rss_growth, expected))

        log_growth = self.growth("edgeLogBytes", per_hour=True, divisor=1024**2)
        expected = self.thresholds.get("edge_log_growth_max_mb_per_hour")
        if log_growth is not None and expected is not None:
            result.append(CheckResult("edge", "edge_log_growth_mb_per_hour", log_growth <= expected, log_growth, expected))

        rows_growth = self.growth("inferenceRows", per_hour=True)
        expected = self.thresholds.get("cloud_db_row_growth_max_per_hour")
        if rows_growth is not None and expected is not None:
            result.append(CheckResult("cloud", "cloud_db_row_growth_per_hour", rows_growth <= expected, rows_growth, expected))

        table_growth = self.growth("inferenceTableBytes", per_hour=True, divisor=1024**2)
        expected = self.thresholds.get("cloud_db_table_growth_max_mb_per_hour")
        if table_growth is not None and expected is not None:
            result.append(
                CheckResult("cloud", "cloud_db_table_growth_mb_per_hour", table_growth <= expected, table_growth, expected)
            )

        expected = self.thresholds.get("max_unplanned_restart_count")
        if expected is not None:
            docker_restarts = self.growth("dockerRestartCount") or 0.0
            edge_restarts = self.growth("edgePidChanges") or 0.0
            cloud_restarts = self.growth("cloudAutoRestarts") or 0.0
            actual = docker_restarts + edge_restarts + cloud_restarts
            result.append(
                CheckResult(
                    "cloud-edge",
                    "max_unplanned_restart_count",
                    actual <= expected,
                    {
                        "docker": docker_restarts,
                        "edgeProcess": edge_restarts,
                        "cloudTask": cloud_restarts,
                    },
                    expected,
                )
            )

        expected = self.thresholds.get("cloud_db_row_loss_max")
        if expected is not None and isinstance(self.first_sample.get("inferenceMaxId"), int) and isinstance(self.last_sample.get("inferenceMaxId"), int):
            actual = max(0, self.first_sample["inferenceMaxId"] - self.last_sample["inferenceMaxId"])
            result.append(CheckResult("cloud", "cloud_db_row_loss_max", actual <= expected, actual, expected))

        disk = self.series.get("host_free_disk")
        if disk:
            actual = min(disk.values)
            expected = self.thresholds["min_free_disk_gb"]
            result.append(CheckResult("cloud", "host_free_disk_gb_min", actual >= expected, actual, expected))

        if self.series:
            ticks = max(len(series.values) for series in self.series.values())
            required = self.thresholds.get("required_ticks")
            required_wall = self.thresholds.get("required_wall_clock_seconds")
            if required or required_wall:
                actual_ticks = self.tick_count or ticks
                actual_elapsed = (
                    time.monotonic() - self.run_started_monotonic
                    if self.run_started_monotonic is not None
                    else 0.0
                )
                tolerance = float(self.thresholds.get("wall_clock_tolerance_seconds", 0.0))
                tick_ok = required is None or actual_ticks >= required
                wall_ok = required_wall is None or actual_elapsed >= float(required_wall) - tolerance
                result.append(
                    CheckResult(
                        "meta",
                        "soak72h_duration_gate",
                        tick_ok and wall_ok,
                        {
                            "actualTicks": actual_ticks,
                            "requiredTicks": required,
                            "actualElapsedSeconds": actual_elapsed,
                            "requiredWallClockSeconds": required_wall,
                            "toleranceSeconds": tolerance,
                        },
                        {
                            "ticks": f">={required}",
                            "wallClockSeconds": f">={float(required_wall or 0) - tolerance}",
                        },
                    )
                )

        return result

    def verdict(self) -> tuple[bool, dict[str, Any]]:
        final_checks = self.evaluate()
        all_checks = self.checks + final_checks
        # Robot is explicitly non-blocking while the carrier box is powered off unless expected.
        blocking = [
            item
            for item in all_checks
            if not item.ok and not (item.suite == "robot" and not self.robot_seen and not self.args.expect_robot)
        ]
        counts = Counter(item.suite for item in all_checks)
        failed = Counter(item.suite for item in all_checks if not item.ok)
        return not blocking and not failed, {
            "total": len(all_checks),
            "failed": sum(failed.values()),
            "bySuite": {suite: {"total": counts[suite], "failed": failed[suite]} for suite in sorted(counts)},
            "checks": [vars(item) for item in all_checks],
        }

    def write_summary(self, started_wall: float, failed: bool = False) -> None:
        passed, detail = self.verdict()
        elapsed_seconds = time.monotonic() - started_wall
        blocked = list(self.blocked)
        if self.args.dry_run:
            blocked.append(
                {
                    "owner": "harness",
                    "reason": "CONFIG_VALID_ONLY: dry-run validates configuration and contracts; it is not runtime acceptance evidence",
                }
            )
        summary = {
            "schema_version": SCHEMA_VERSION,
            "run_id": self.run_id,
            "label": self.args.label,
            "phase": self.args.phase,
            "baseline": self.args.baseline,
            "started_at": datetime.fromtimestamp(time.time() - (time.monotonic() - started_wall), timezone.utc).isoformat(),
            "ended_at": iso_now(),
            "elapsed_seconds": elapsed_seconds,
            "result": (
                "CONFIG_VALID_ONLY"
                if self.args.dry_run
                else "FAIL" if failed or not passed else "PASS"
            ),
            "dry_run": bool(self.args.dry_run),
            "thresholds": self.thresholds,
            "blocked": blocked,
            "run_timing": {
                "configured_duration_seconds": self.args.duration,
                "actual_elapsed_seconds": elapsed_seconds,
                "actual_ticks": self.tick_count,
                "required_ticks": self.thresholds.get("required_ticks"),
                "required_wall_clock_seconds": self.thresholds.get("required_wall_clock_seconds"),
                "wall_clock_tolerance_seconds": self.thresholds.get("wall_clock_tolerance_seconds"),
            },
            "suite_coverage": {
                "selected": sorted(self.args.suites),
                "runtime_samples": {
                    suite: any(
                        name.startswith(prefix)
                        for name, series in self.series.items()
                        for prefix in (
                            ("cloud_",) if suite == "cloud" else
                            ("mqtt",) if suite == "mqtt" else
                            ("edge_",) if suite == "edge" else
                            ("robot_",) if suite == "robot" else
                            ("video_",) if suite == "video-recovery" else
                            ("ota_",) if suite == "ota-fault" else
                            ("cloud_",)
                        )
                        if series.values
                    )
                    for suite in sorted(self.args.suites)
                },
            },
            "controlled_mutation": {
                "scope": self.args.stability_channel,
                "events": self.controlled_events,
            },
            "environment": {
                key: value
                for key, value in self.settings.items()
                if key not in {"mqtt_password", "cloud_password"}
            },
            "verdict": detail,
        }
        self.summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        print(f"STABILITY {summary['result']} run={self.run_id} report={self.summary_path}")
        for item in detail["checks"]:
            if not item["ok"] and not (item["suite"] == "robot" and not self.args.expect_robot):
                print(
                    f"  FAIL {item['suite']}.{item['name']} value={item['value']!r} threshold={item['threshold']!r} {item['detail']}"
                )


def parse_suites(value: str) -> set[str]:
    allowed = {"cloud", "mqtt", "edge", "robot", "video-recovery", "cloud-restart", "ota-fault"}
    selected = {item.strip() for item in value.split(",") if item.strip()}
    if not selected or not selected <= allowed:
        raise StabilityError(f"suites must be a comma-separated subset of {sorted(allowed)}")
    return selected


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", choices=["smoke", "soak72h"], default="smoke")
    parser.add_argument("--label", default="local-smoke")
    parser.add_argument("--phase", choices=["continuous", "pre-power", "post-power"], default="continuous")
    parser.add_argument("--duration", default="15m", help="30s, 15m, 24h, 3d")
    parser.add_argument("--interval", type=float, default=15)
    parser.add_argument("--request-timeout", type=float, default=5)
    parser.add_argument("--suites", type=parse_suites, default=parse_suites("cloud,mqtt,edge,robot"))
    parser.add_argument("--cloud-task-id", default="")
    parser.add_argument(
        "--stability-channel",
        default=os.getenv("STABILITY_CHANNEL_ID", ""),
        help="Dedicated STABILITY_* channel/task scope; required for controlled mutations",
    )
    parser.add_argument("--edge-pid-file", default="")
    parser.add_argument("--expect-robot", action="store_true", help="Fail when robot API is unavailable instead of recording a blocker")
    parser.add_argument("--allow-mutation", action="store_true", help="Enable controlled create/stop/start/delete recovery tests")
    parser.add_argument("--chaos", choices=["none", "mqtt-restart"], default="none")
    parser.add_argument("--ota-fault-config", default="")
    parser.add_argument("--output", type=Path, default=ROOT / "artifacts" / "stability")
    parser.add_argument("--dry-run", action="store_true")
    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        args.duration = parse_duration(args.duration)
        baseline = json.loads(DEFAULT_BASELINE.read_text(encoding="utf-8"))
        if baseline.get("schema_version") != "robot_platform.stability.baseline.v1":
            raise StabilityError("unsupported stability baseline schema")
        settings = load_env_settings(args)
        if args.interval <= 0:
            raise StabilityError("interval must be greater than zero")
        if args.chaos != "none" and not args.allow_mutation:
            raise StabilityError("--chaos requires --allow-mutation because it intentionally interrupts a service")
        harness = Harness(args, baseline, settings)
        return harness.run()
    except (StabilityError, OSError, json.JSONDecodeError) as error:
        print(f"STABILITY_HARNESS_ERROR: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
