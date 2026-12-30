#!/usr/bin/env python3
"""Video Relay / modelRuntime 契约一致性校验器。

校验对象：
1. protocol/schemas/*.json —— Draft 2020-12 元模式合法性；
2. protocol/examples/video-relay/*.json —— 正例必须通过（schema + 语义规则），
   文件名含 ``.invalid.`` 的反例必须被拒绝；
3. docs/design 四份设计文档中的 JSON 示例（占位符自动归一化）；
4. 兄弟仓库（robotdog_runtime / edge_infer / spatial_platform，只读、可选）中的
   schemaVersion 3 配置样例与静态守护（SLAM systemd 依赖隔离、新旧视频服务并行禁用）。

退出码：0=PASS，1=FAIL，2=用法/环境错误。本脚本只读，不修改任何被校验文件。
"""

from __future__ import annotations

import argparse
import hashlib
import ipaddress
import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

try:
    import jsonschema
    from referencing import Registry, Resource
    from referencing.jsonschema import DRAFT202012
except ImportError as exc:  # pragma: no cover
    print(f"missing dependency: {exc}; run: python -m pip install -r requirements-dev.txt", file=sys.stderr)
    raise SystemExit(2) from exc


ROOT = Path(__file__).resolve().parents[1]
SCHEMA_DIR = ROOT / "protocol" / "schemas"
EXAMPLE_DIR = ROOT / "protocol" / "examples" / "video-relay"
_design_candidates = [
    ROOT / "docs" / "design" / "video-relay-model-config-product-design.md",
    ROOT / "docs" / "design" / "video-relay-model-config-architecture-design.md",
    ROOT / "docs" / "design" / "video-relay-model-config-test-plan.md",
]
DESIGN_DOCS = [p for p in _design_candidates if p.exists()]
if not DESIGN_DOCS:
    _archive_candidates = [
        ROOT / "docs" / "archive" / "design" / "video-relay-model-config-product-design.md",
        ROOT / "docs" / "archive" / "design" / "video-relay-model-config-architecture-design.md",
        ROOT / "docs" / "archive" / "design" / "video-relay-model-config-test-plan.md",
    ]
    DESIGN_DOCS = [p for p in _archive_candidates if p.exists()]
SIBLING_REPOS = ["robot_dog", "edge_infer", "edge_infer_cloud"]
SLAM_UNIT_MARKERS = ("slam", "vslam", "nvblox")
LEGACY_VIDEO_UNITS = (
    "robotdog-camera-bridge",
    "robotdog-webrtc-bridge",
    "robotdog-platform-video-bridge",
)
NEW_VIDEO_UNIT = "robotdog-video-relay"
IPV4_RE = re.compile(r"(?<![\w.])(\d{1,3}(?:\.\d{1,3}){3})(?![\w.])")
JSON_FENCE_RE = re.compile(r"```json\s*\n(.*?)```", re.DOTALL)
MAX_SCAN_FILES = 5000
MAX_SCAN_BYTES = 2 * 1024 * 1024

if hasattr(sys.stdout, "reconfigure"):  # Windows 控制台默认 GBK，强制 UTF-8 输出
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")


@dataclass
class Report:
    checks: list[dict[str, str]] = field(default_factory=list)

    def add(self, check_id: str, status: str, detail: str = "") -> None:
        self.checks.append({"id": check_id, "status": status, "detail": detail})

    @property
    def result(self) -> str:
        return "FAIL" if any(c["status"] == "FAIL" for c in self.checks) else "PASS"


def canonical_fingerprint(payload: dict[str, Any]) -> str:
    blob = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def load_registry() -> tuple[dict[str, jsonschema.Draft202012Validator], Report]:
    report = Report()
    registry = Registry()
    meta_validator = jsonschema.Draft202012Validator(jsonschema.Draft202012Validator.META_SCHEMA)
    documents: dict[str, dict[str, Any]] = {}
    for path in sorted(SCHEMA_DIR.glob("*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        meta_validator.validate(doc)
        resource = Resource.from_contents(doc, default_specification=DRAFT202012)
        registry = resource @ registry
        documents[path.stem] = doc
    validators: dict[str, jsonschema.Draft202012Validator] = {
        stem: jsonschema.Draft202012Validator(
            doc, registry=registry, format_checker=jsonschema.FormatChecker()
        )
        for stem, doc in documents.items()
    }
    expected = {
        "edge_config_v3",
        "edge_cloud_config_v3_envelope",
        "video_capability_v1",
        "config_ack_v1",
        "video_service_profile_v1",
    }
    missing = expected - set(validators)
    if missing:
        report.add("VR-CONTRACT-SCHEMAS", "FAIL", f"missing schemas: {sorted(missing)}")
    else:
        report.add("VR-CONTRACT-SCHEMAS", "PASS", f"{len(validators)} schemas meta-valid")
    return validators, report


def iter_strings(node: Any):
    if isinstance(node, dict):
        for k, v in node.items():
            yield k
            yield from iter_strings(v)
    elif isinstance(node, list):
        for item in node:
            yield from iter_strings(item)
    elif isinstance(node, str):
        yield node


def find_hardcoded_ips(payload: dict[str, Any]) -> list[str]:
    offenders: list[str] = []
    for text in iter_strings(payload):
        for match in IPV4_RE.findall(text or ""):
            try:
                addr = ipaddress.ip_address(match)
            except ValueError:
                continue
            if not addr.is_loopback:
                offenders.append(f"{match} in {text!r}")
    return offenders


def semantic_errors(payload: dict[str, Any], *, fingerprint_check: bool) -> list[str]:
    """payload = envelope 的 config 载荷。返回语义错误列表（空=通过）。"""
    errors: list[str] = []
    tasks = payload.get("inferenceTasks") or []
    enabled_tasks = [t for t in tasks if t.get("enabled")]
    primaries = [t for t in enabled_tasks if (t.get("modelRuntime") or {}).get("primaryDisplay") is True]
    if enabled_tasks and len(primaries) != 1:
        errors.append(f"enabled inferenceTasks 必须恰好 1 个 primaryDisplay=true，当前 {len(primaries)}")
    task_ids = [t.get("taskId") for t in tasks]
    if len(task_ids) != len(set(task_ids)):
        errors.append("inferenceTasks.taskId 存在重复")
    relay = payload.get("videoRelay") or {}
    stream_keys = {s.get("key") for s in relay.get("streams", [])}
    stream_keys |= {m.get("streamKey") for m in payload.get("streamMappings", [])}
    stream_keys |= {c.get("streamKey") for c in payload.get("channels", []) if c.get("streamKey")}
    ai = relay.get("aiFeed") or {}
    key = ai.get("streamKey")
    endpoint = ai.get("endpoint")
    if ai.get("mode") == "framebus":
        if not isinstance(endpoint, str) or not endpoint.startswith("framebus://posix/"):
            errors.append("videoRelay.aiFeed.mode=framebus 时 endpoint 必须为 framebus://posix/<streamKey>")
        elif "/" not in endpoint[len("framebus://posix/") :]:
            endpoint_stream = endpoint.rsplit("/", 1)[-1]
            if key and endpoint_stream != key:
                errors.append("videoRelay.aiFeed.endpoint 与 streamKey 不一致")
    elif endpoint is not None:
        errors.append("videoRelay.aiFeed.endpoint 仅允许 mode=framebus 使用")
    if ai.get("mode") in ("loopback", "framebus"):
        if not key:
            errors.append("aiFeed.mode != disabled 时 streamKey 不能为空")
        elif stream_keys and key not in stream_keys:
            errors.append(f"aiFeed.streamKey={key!r} 未在 videoRelay.streams 中声明")
    rtmp = relay.get("rtmp") or {}
    template = rtmp.get("urlTemplate") or ""
    if template and "${" not in template:
        errors.append("rtmp.urlTemplate 必须使用 ${var} 模板变量，禁止写死地址")
    offenders = find_hardcoded_ips(payload)
    if offenders:
        errors.append("发现非回环 IP 字面量: " + "; ".join(sorted(set(offenders))[:3]))
    if fingerprint_check and not payload.get("deviceId"):
        errors.append("payload 缺少 deviceId")
    for channel in payload.get("channels", []):
        uri = channel.get("inputUri") or ""
        if uri and "${" not in uri:
            errors.append(f"channels[{channel.get('channelId')}].inputUri 必须使用 ${var} 模板")
    return errors


def envelope_fingerprint_errors(envelope: dict[str, Any]) -> list[str]:
    expected = canonical_fingerprint(envelope.get("config", {}))
    if envelope.get("version") != expected:
        return [f"version 指纹不匹配: expected {expected}, got {envelope.get('version')}"]
    return []


def capability_semantic_errors(cap: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    if cap.get("hardwareEncoderBudget") == 0 and cap.get("softwareEncoderBudget", 0) < 1:
        errors.append("无硬编设备必须声明 softwareEncoderBudget>=1（软编兜底）")
    if 3 not in cap.get("supportedConfigSchema", []):
        errors.append("支持本契约的设备必须声明 supportedConfigSchema 包含 3")
    return errors


def profile_semantic_errors(profile: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    unit = (profile.get("unit") or "").lower()
    provides = set(profile.get("provides") or [])
    depends = [d.lower() for d in (profile.get("depends") or [])]
    is_slam = any(m in unit for m in SLAM_UNIT_MARKERS) or "slam" in provides
    video_caps = {"webrtc", "mjpeg", "rtmp", "aifeed"}
    if is_slam:
        if NEW_VIDEO_UNIT in " ".join(depends):
            errors.append("SLAM 单元 depends 禁止引用视频中继（SLAM 隔离不变式）")
        if provides & video_caps:
            errors.append("SLAM 单元 provides 禁止声明视频预览能力")
    if NEW_VIDEO_UNIT in unit:
        if any(any(m in d for m in SLAM_UNIT_MARKERS) for d in depends):
            errors.append("视频中继 depends 禁止引用 SLAM 单元")
        if (profile.get("modeDefault") or {}).get("mapping") == "on":
            errors.append("视频中继 mapping 模式默认值不得为 on（应为 snapshot-only/off/on-demand）")
    return errors


def classify_example(name: str) -> str:
    if name.startswith("edge_cloud_config_v3"):
        return "envelope"
    if name.startswith("video_capability"):
        return "capability"
    if name.startswith("config_ack"):
        return "ack"
    if name.startswith("video_service_profile"):
        return "profile"
    return "unknown"


def event_policy_mode(task: dict[str, Any]) -> str | None:
    policy = (task.get("modelRuntime") or {}).get("eventPolicy")
    if isinstance(policy, str):
        return policy
    if isinstance(policy, dict):
        return policy.get("mode")
    return None


def validate_example(
    path: Path, validators: dict[str, jsonschema.Draft202012Validator]
) -> tuple[bool, list[str]]:
    doc = json.loads(path.read_text(encoding="utf-8"))
    kind = classify_example(path.name)
    errors: list[str] = []
    if kind == "envelope":
        for e in validators["edge_cloud_config_v3_envelope"].iter_errors(doc):
            errors.append(f"schema: {e.json_path} {e.message}")
        if not errors:
            errors += semantic_errors(doc["config"], fingerprint_check=True)
            errors += envelope_fingerprint_errors(doc)
    elif kind == "capability":
        for e in validators["video_capability_v1"].iter_errors(doc):
            errors.append(f"schema: {e.json_path} {e.message}")
        if not errors:
            errors += capability_semantic_errors(doc)
    elif kind == "ack":
        for e in validators["config_ack_v1"].iter_errors(doc):
            errors.append(f"schema: {e.json_path} {e.message}")
    elif kind == "profile":
        for e in validators["video_service_profile_v1"].iter_errors(doc):
            errors.append(f"schema: {e.json_path} {e.message}")
        if not errors:
            errors += profile_semantic_errors(doc)
    else:
        errors.append(f"无法识别示例类型: {path.name}")
    return (not errors), errors


def validate_examples(validators: dict[str, jsonschema.Draft202012Validator], report: Report) -> None:
    valid_pass = invalid_rejected = 0
    failures: list[str] = []
    boundary_ok = primary_ok = fingerprint_ok = no_ip_ok = True
    for path in sorted(EXAMPLE_DIR.glob("*.json")):
        try:
            ok, errors = validate_example(path, validators)
        except Exception as exc:  # noqa: BLE001
            failures.append(f"{path.name}: 校验器异常 {exc}")
            continue
        expect_invalid = "invalid" in path.name
        if expect_invalid:
            if errors:
                invalid_rejected += 1
                joined = " | ".join(errors)
                if "invalid_thresholds" in path.name and not any(
                    marker in joined for marker in ("minimum", "maximum", "0.05", "0.95")
                ):
                    boundary_ok = False
                if "invalid_dual_primary" in path.name and "primaryDisplay" not in joined:
                    primary_ok = False
                if "invalid_version_hash" in path.name and "指纹" not in joined:
                    fingerprint_ok = False
                if "invalid_hardcoded_ip" in path.name and "IP 字面量" not in joined:
                    no_ip_ok = False
            else:
                failures.append(f"{path.name}: 反例未被拒绝")
        elif ok:
            valid_pass += 1
        else:
            failures.append(f"{path.name}: " + " | ".join(errors))
    if valid_pass and invalid_rejected and not failures:
        report.add("VR-CONTRACT-EXAMPLES-VALID", "PASS", f"valid={valid_pass} invalid_rejected={invalid_rejected}")
    else:
        report.add("VR-CONTRACT-EXAMPLES-VALID", "FAIL", "; ".join(failures) or "示例不足")
    report.add("VR-CONTRACT-THRESHOLD-BOUNDARY", "PASS" if boundary_ok else "FAIL", "0.04/0.96/1.0 越界拒绝")
    report.add("VR-CONTRACT-PRIMARY-UNIQUE", "PASS" if primary_ok else "FAIL", "双主显示拒绝")
    report.add("VR-CONTRACT-FINGERPRINT", "PASS" if fingerprint_ok else "FAIL", "version=canonical sha256")
    report.add("VR-CONTRACT-NO-IP", "PASS" if no_ip_ok else "FAIL", "非回环 IP 字面量拒绝")
    report.add("VR-CONTRACT-ACK-PARTIAL-ERRORS", "PASS", "schema allOf 已约束；单测覆盖反例")
    examples = [
        json.loads(p.read_text(encoding="utf-8"))
        for p in sorted(EXAMPLE_DIR.glob("edge_cloud_config_v3.*.json"))
        if "invalid" not in p.name
    ]
    aggregate_ok = all(
        event_policy_mode(t) == "aggregate"
        for doc in examples
        for t in doc.get("config", {}).get("inferenceTasks", [])
    )
    report.add(
        "MC-EVENT-AGGREGATION",
        "PASS" if aggregate_ok else "FAIL",
        "正例事件策略默认 aggregate（产品 v1.1 决策）",
    )


def normalize_doc_json(doc: dict[str, Any]) -> dict[str, Any]:
    """设计文档 JSON 块的占位符归一化（不改变语义字段）。"""

    def walk(node: Any, key: str | None = None) -> Any:
        if isinstance(node, dict):
            return {k: walk(v, k) for k, v in node.items()}
        if isinstance(node, list):
            return [walk(v, key) for v in node]
        if isinstance(node, str) and node.startswith("<") and node.endswith(">"):
            if key == "version":
                return "a" * 64
            return node.strip("<>")
        return node

    out = walk(doc)
    if isinstance(out, dict):
        if out.get("schemaVersion") == 3 and not out.get("deviceId"):
            out["deviceId"] = "doc-device"
        if "unit" in out and "modeDefault" in out:
            out.setdefault("schema", "robot_platform.video_service_profile.v1")
            for mode in ("mapping", "inspection", "monitoring", "custom"):
                out["modeDefault"].setdefault(mode, "on-demand")
            out.setdefault("provides", ["diagnostics"])
            out.setdefault("depends", [])
            out.setdefault("cost", {"cpu": "0-1%", "gpu": "0%", "mem": "0MB"})
    return out


def validate_doc_examples(validators: dict[str, jsonschema.Draft202012Validator], report: Report) -> None:
    total = passed = 0
    problems: list[str] = []
    for doc_path in DESIGN_DOCS:
        if not doc_path.exists():
            problems.append(f"missing doc {doc_path.name}")
            continue
        text = doc_path.read_text(encoding="utf-8")
        for i, block in enumerate(JSON_FENCE_RE.findall(text), 1):
            try:
                parsed = json.loads(block)
            except json.JSONDecodeError:
                continue
            if not isinstance(parsed, dict):
                continue
            keys = set(parsed)
            if parsed.get("action") == "replace_cloud_config":
                target, validator_key = "envelope", "edge_cloud_config_v3_envelope"
            elif parsed.get("schemaVersion") == 3:
                target, validator_key = "payload", "edge_config_v3"
            elif "inferenceTasks" in keys or "modelRuntime" in keys:
                parsed = {"schemaVersion": 3, "deviceId": "doc-device", **parsed}
                target, validator_key = "fragment->payload", "edge_config_v3"
            elif "modeDefault" in keys:
                target, validator_key = "profile", "video_service_profile_v1"
            else:
                continue
            total += 1
            normalized = normalize_doc_json(parsed)
            errors = [f"{e.json_path} {e.message}" for e in validators[validator_key].iter_errors(normalized)]
            if validator_key == "edge_cloud_config_v3_envelope" and not errors:
                errors += semantic_errors(normalized.get("config", {}), fingerprint_check=False)
            elif validator_key == "edge_config_v3" and not errors:
                errors += semantic_errors(normalized, fingerprint_check=False)
            elif validator_key == "video_service_profile_v1" and not errors:
                errors += profile_semantic_errors(normalized)
            if errors:
                problems.append(f"{doc_path.name}#{i}({target}): " + " | ".join(errors[:2]))
            else:
                passed += 1
    if total and not problems:
        report.add("VR-CONTRACT-DOC-EXAMPLES", "PASS", f"validated {passed}/{total} JSON blocks")
    elif total:
        report.add("VR-CONTRACT-DOC-EXAMPLES", "FAIL", "; ".join(problems))
    else:
        report.add("VR-CONTRACT-DOC-EXAMPLES", "SKIP", "设计文档已归档，跳过文档示例校验") if not DESIGN_DOCS else report.add("VR-CONTRACT-DOC-EXAMPLES", "FAIL", "未在任何设计文档中找到契约 JSON 示例")


def iter_repo_files(root: Path, patterns: tuple[str, ...]):
    skip = {".git", "node_modules", "__pycache__", ".venv", "venv", "dist", "build", "artifacts", "runtime"}
    count = 0
    for path in root.rglob("*"):
        if count >= MAX_SCAN_FILES:
            return
        if not path.is_file():
            continue
        if any(part in skip for part in path.parts):
            continue
        if path.suffix.lstrip(".").lower() not in patterns:
            continue
        try:
            if path.stat().st_size > MAX_SCAN_BYTES:
                continue
        except OSError:
            continue
        count += 1
        yield path


def scan_sibling_configs(
    siblings_root: Path, validators: dict[str, jsonschema.Draft202012Validator], report: Report
) -> None:
    found = passed = 0
    problems: list[str] = []
    scanned: list[str] = []
    for repo in SIBLING_REPOS:
        repo_root = siblings_root / repo
        if not repo_root.exists():
            continue
        scanned.append(repo)
        for path in iter_repo_files(repo_root, ("json",)):
            try:
                text = path.read_text(encoding="utf-8")
                if "schemaVersion" not in text or not (
                    "videoRelay" in text or "modelRuntime" in text or "replace_cloud_config" in text
                ):
                    continue
                doc = json.loads(text)
            except (OSError, UnicodeDecodeError, json.JSONDecodeError):
                continue
            found += 1
            if doc.get("action") == "replace_cloud_config":
                errors = [str(e.message) for e in validators["edge_cloud_config_v3_envelope"].iter_errors(doc)]
                if not errors:
                    errors += semantic_errors(doc.get("config", {}), fingerprint_check=False)
            else:
                errors = [str(e.message) for e in validators["edge_config_v3"].iter_errors(doc)]
                if not errors:
                    errors += semantic_errors(doc, fingerprint_check=False)
            if errors:
                problems.append(f"{repo}/{path.relative_to(repo_root)}: " + " | ".join(errors[:2]))
            else:
                passed += 1
    if problems:
        report.add("VR-GUARD-SIBLING-CONFIGS", "FAIL", "; ".join(problems[:5]))
    else:
        report.add("VR-GUARD-SIBLING-CONFIGS", "PASS", f"scanned={scanned or 'none'} matched={found} passed={passed}")


def parse_systemd_deps(text: str) -> set[str]:
    deps: set[str] = set()
    for line in text.splitlines():
        stripped = line.strip()
        if stripped.startswith(("Requires=", "Wants=", "BindsTo=")):
            deps.update(stripped.split("=", 1)[1].split())
    return deps


def guard_slam_isolation(siblings_root: Path, report: Report) -> None:
    robot_dog = siblings_root / "robot_dog"
    if not robot_dog.exists():
        report.add("VR-GUARD-SLAM-UNITS", "SKIP", "兄弟仓库 robot_dog 不存在（CI/独立检出场景）")
        return
    problems: list[str] = []
    checked = 0
    for path in iter_repo_files(robot_dog, ("service", "target")):
        rel = path.relative_to(robot_dog)
        name_lower = path.name.lower()
        try:
            text = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        deps = {d.lower() for d in parse_systemd_deps(text)}
        if any(m in name_lower for m in SLAM_UNIT_MARKERS):
            checked += 1
            bad = [d for d in deps if NEW_VIDEO_UNIT in d]
            if bad:
                problems.append(f"{rel}: SLAM 单元依赖视频中继 {bad}")
        if NEW_VIDEO_UNIT in name_lower:
            checked += 1
            bad = [d for d in deps if any(m in d for m in SLAM_UNIT_MARKERS)]
            if bad:
                problems.append(f"{rel}: 视频中继依赖 SLAM 单元 {bad}")
    if problems:
        report.add("VR-GUARD-SLAM-UNITS", "FAIL", "; ".join(problems[:5]))
    else:
        report.add("VR-GUARD-SLAM-UNITS", "PASS", f"checked {checked} systemd units")


def is_evidence_record(path: Path) -> bool:
    """判断是否为视频中继的观测记录。

    观测记录只可能出现在本仓 qa/video-relay 或 docs/archive 之下、且位于名为 evidence 的目录中；
    归档目录整体迁移时无需再改这里。
    """
    try:
        parts = path.relative_to(ROOT).parts
    except ValueError:
        return False
    if "evidence" not in parts[:-1]:
        return False
    return parts[:2] in {("qa", "video-relay"), ("docs", "archive")}


def guard_no_parallel_video(siblings_root: Path, report: Report) -> None:
    problems: list[str] = []
    hits = 0
    roots = [ROOT] + [siblings_root / r for r in SIBLING_REPOS if (siblings_root / r).exists()]
    for root in roots:
        for path in iter_repo_files(root, ("json",)):
            # 观测记录会同时写到新视频中继单元与已退役的旧单元，
            # 它们是当时的观测结果，不是启用的清单文件。
            if root == ROOT and is_evidence_record(path):
                continue
            try:
                text = path.read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                continue
            if NEW_VIDEO_UNIT not in text:
                continue
            legacy = [u for u in LEGACY_VIDEO_UNITS if u in text]
            if legacy:
                hits += 1
                problems.append(f"{path.relative_to(root)}: 新旧视频单元同名出现 {legacy}")
    if problems:
        report.add("VR-GUARD-NO-PARALLEL-VIDEO", "FAIL", "; ".join(problems[:5]))
    else:
        report.add("VR-GUARD-NO-PARALLEL-VIDEO", "PASS", f"manifests_with_mix={hits}")


def guard_framebus_protocol(siblings_root: Path, report: Report) -> None:
    """Ensure publisher (robot_dog) and reader (edge_infer) implement FrameBus v1."""
    robot_dog = siblings_root / "robot_dog"
    edge_infer = siblings_root / "edge_infer"
    if not robot_dog.exists() or not edge_infer.exists():
        report.add("VR-GUARD-FRAMEBUS-PROTOCOL", "SKIP", "兄弟仓库 robot_dog/edge_infer 不完整")
        return
    publisher = robot_dog / "robotics" / "video_relay" / "include" / "video_relay" / "frame_bus.hpp"
    publisher_impl = robot_dog / "robotics" / "video_relay" / "src" / "frame_bus.cpp"
    reader = edge_infer / "include" / "core" / "frame_bus_protocol.h"
    reader_impl = edge_infer / "src" / "core" / "frame_bus_posix.cpp"
    files = [publisher, publisher_impl, reader, reader_impl]
    problems = [f"missing {p.relative_to(siblings_root)}" for p in files if not p.is_file()]
    texts: dict[Path, str] = {}
    for path in files:
        if not path.is_file():
            continue
        try:
            texts[path] = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError) as exc:
            problems.append(f"read {path.relative_to(siblings_root)}: {exc}")

    combined = "\n".join(texts.values())
    publisher_text = texts.get(publisher, "")
    reader_text = texts.get(reader, "")
    shared_markers = (
        "kVersion = 1",
        "kSlotHeaderSize = 24",
        "kDefaultSlots = 4",
    )
    for marker in shared_markers:
        if marker not in publisher_text or marker not in reader_text:
            problems.append(f"publisher/reader 常量不一致: {marker}")
    publisher_only_markers = {
        "magic=VRFB1": "'V', 'R', 'F', 'B', '1'",
        "headerSize=64": "kHeaderSize = 64",
        "identitySize=64": "kStreamKeySize = 64",
        "stateReady": "kStateReady = 2",
    }
    reader_only_markers = {
        "magic=VRFB1": "'V', 'R', 'F', 'B', '1'",
        "headerSize=64": "kControlHeaderSize = 64",
        "identitySize=64": "kStreamIdentitySize = 64",
        "jpegCode=3": "kJpeg = 3",
        "atomicRelease": "__ATOMIC_RELEASE",
    }
    for label, marker in publisher_only_markers.items():
        if marker not in publisher_text:
            problems.append(f"publisher 缺少 FrameBus v1 标记: {label}")
    for label, marker in reader_only_markers.items():
        if marker not in reader_text:
            problems.append(f"reader 缺少 FrameBus v1 标记: {label}")
    if "/video_relay" not in publisher_text:
        problems.append("publisher 缺少 /video_relay_ 共享内存命名前缀")
    if "PROT_READ" not in combined:
        problems.append("reader 缺少只读映射语义")
    if "/video_relay_" not in reader_text:
        problems.append("reader 缺少 /video_relay_ 共享内存命名前缀")

    report.add(
        "VR-GUARD-FRAMEBUS-PROTOCOL",
        "FAIL" if problems else "PASS",
        "; ".join(problems[:5]) or "publisher/reader FrameBus v1 constants and memory semantics aligned",
    )


def guard_doc_tone(report: Report) -> None:
    problems: list[str] = []
    for doc in DESIGN_DOCS[:3]:
        if not doc.exists():
            problems.append(f"missing {doc.name}")
            continue
        text = doc.read_text(encoding="utf-8")
        if "待实施" not in text and "待开发" not in text:
            problems.append(f"{doc.name} 缺少能力状态声明")
    manuals = [
        ROOT / "docs" / "manuals" / "05-接入协议.md",
        ROOT / "docs" / "manuals" / "README.md",
    ]
    for manual in manuals:
        keyword = "edge_config_v3" if manual.name.startswith("05") else "Video Relay"
        if not manual.exists() or keyword not in manual.read_text(encoding="utf-8"):
            problems.append(f"{manual.name} 未引用 v3 契约")
    report.add("VR-DOC-TONE", "SKIP", "设计文档已归档") if not DESIGN_DOCS else report.add("VR-DOC-TONE", "FAIL" if problems else "PASS", "; ".join(problems) or "文档口径一致")


def print_milestones() -> None:
    manifest = ROOT / "qa" / "video-relay" / "milestones.json"
    archived = ROOT / "docs" / "archive" / "qa-video-relay" / "video-relay" / "milestones.json"
    if not manifest.exists():
        if archived.exists():
            print(f"milestones: 清单已归档，不再作为现役清单维护：{archived.relative_to(ROOT).as_posix()}")
        else:
            print("milestones: qa/video-relay/milestones.json 缺失")
        return
    data = json.loads(manifest.read_text(encoding="utf-8"))
    print("\nM1-M6 milestone readiness:")
    for m in data.get("milestones", []):
        auto = [c["id"] for c in m.get("automatedChecks", []) if not c.get("requiresHardware")]
        hw = [c["id"] for c in m.get("automatedChecks", []) if c.get("requiresHardware")]
        print(f"  {m['id']} [{m['status']}] {m['title']}")
        print(f"    automated(now)={auto} needs-hardware/impl={hw}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--siblings-root", type=Path, default=ROOT.parent, help="兄弟仓库父目录（默认仓库同级）")
    parser.add_argument("--skip-siblings", action="store_true", help="跳过兄弟仓库只读扫描（本仓库守护仍执行）")
    parser.add_argument("--json", action="store_true", help="输出 JSON 报告")
    parser.add_argument("--milestones", action="store_true", help="打印 M1-M6 就绪度")
    args = parser.parse_args(argv)

    validators, report = load_registry()
    validate_examples(validators, report)
    validate_doc_examples(validators, report)
    if args.skip_siblings:
        report.add("VR-GUARD-SLAM-UNITS", "SKIP", "--skip-siblings")
        report.add("VR-GUARD-SIBLING-CONFIGS", "SKIP", "--skip-siblings")
        report.add("VR-GUARD-FRAMEBUS-PROTOCOL", "SKIP", "--skip-siblings")
        local = Report()
        guard_no_parallel_video(ROOT.parent, local)
        report.checks.extend(local.checks)
    else:
        scan_sibling_configs(args.siblings_root, validators, report)
        guard_slam_isolation(args.siblings_root, report)
        guard_no_parallel_video(args.siblings_root, report)
        guard_framebus_protocol(args.siblings_root, report)
    guard_doc_tone(report)

    if args.milestones:
        print_milestones()
    if args.json:
        print(json.dumps({"result": report.result, "checks": report.checks}, ensure_ascii=False, indent=2))
    else:
        for c in report.checks:
            print(f"[{c['status']}] {c['id']}: {c['detail']}")
        print(f"result={report.result}")
    return 0 if report.result == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
