#!/usr/bin/env python3
"""robot_platform developer CLI."""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path
from typing import Any, Sequence


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from bridge.bridge_config import profile_name  # noqa: E402


SCHEMA_PATH = ROOT / "protocol" / "schemas" / "robot_platform_state_v1.json"
VERSION = "1.0.0"


class DevError(RuntimeError):
    pass


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "-", value.strip()).strip("-").lower()
    if not slug or not re.fullmatch(r"[a-z][a-z0-9_-]*", slug):
        raise DevError("name must start with a letter and contain only letters, digits, '-' and '_'")
    return slug


def pascalify(value: str) -> str:
    return "".join(part[:1].upper() + part[1:] for part in re.split(r"[-_]+", value) if part)


def render_project(template: str, name: str, destination: Path) -> Path:
    source = ROOT / "templates" / template
    if not source.is_dir():
        raise DevError(f"unknown template: {template}")
    if destination.exists():
        raise DevError(f"destination already exists: {destination}")
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(source, destination)
    slug = slugify(name)
    replacements = {
        "plugin": {
            "{{PLUGIN_NAME}}": name,
            "{{PLUGIN_SLUG}}": slug,
            "{{PLUGIN_CLASS}}": f"{pascalify(slug)}Plugin",
        },
        "adapter": {
            "{{ADAPTER_SLUG}}": slug,
            "{{ADAPTER_NAME}}": name,
            "{{DEVICE_ID}}": f"{slug}_001",
        },
    }.get(template)
    if replacements is None:
        raise DevError(f"template is not renderable: {template}")
    for path in destination.rglob("*"):
        if not path.is_file():
            continue
        text = path.read_text(encoding="utf-8")
        for old, new in replacements.items():
            text = text.replace(old, new)
        path.write_text(text, encoding="utf-8")
        if template == "plugin" and path.name == "plugin.py":
            os.chmod(path, path.stat().st_mode | 0o111)
        if template == "adapter" and path.name == "adapter.py":
            os.chmod(path, path.stat().st_mode | 0o111)
    return destination


def validate_states(paths: Sequence[str]) -> bool:
    try:
        import jsonschema
    except ImportError as error:
        raise DevError("jsonschema is required: python -m pip install -r requirements-dev.txt") from error

    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    validator = jsonschema.Draft202012Validator(schema, format_checker=jsonschema.FormatChecker())
    valid = True
    total = 0
    for path_value in paths:
        if path_value == "-":
            name = "<stdin>"
            payload = sys.stdin.read()
            for line_number, line in enumerate(payload.splitlines(), start=1):
                if not line.strip():
                    continue
                if not _validate_one(f"{name}:{line_number}", line, validator):
                    valid = False
                total += 1
            continue
        path = Path(path_value)
        candidates = sorted(path.rglob("*.json")) if path.is_dir() else [path]
        for candidate in candidates:
            if not _validate_one(candidate.name, candidate.read_text(encoding="utf-8"), validator):
                valid = False
            total += 1
    print(f"validated={total} result={'PASS' if valid else 'FAIL'}")
    return valid


def _validate_one(name: str, payload: str, validator: Any) -> bool:
    try:
        instance = json.loads(payload)
    except json.JSONDecodeError as error:
        print(f"{name}: FAIL json: {error}", file=sys.stderr)
        return False
    errors = sorted(validator.iter_errors(instance), key=lambda error: list(error.absolute_path))
    if errors:
        for error in errors:
            location = ".".join(str(item) for item in error.absolute_path) or "<root>"
            print(f"{name}: FAIL {location}: {error.message}", file=sys.stderr)
        return False
    print(f"{name}: PASS")
    return True


def parse_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        values[key.strip()] = value.strip()
    return values


def parse_scope(value: str, allowed: set[str]) -> set[str]:
    selected = {item.strip() for item in value.split(",") if item.strip()}
    unknown = selected - allowed
    if unknown:
        raise DevError(f"unknown scope: {', '.join(sorted(unknown))}")
    if not selected:
        raise DevError("scope cannot be empty")
    return selected


def tcp_reachable(host: str, port: int, timeout: float = 2.0) -> tuple[bool, str]:
    started = time.monotonic()
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True, f"{(time.monotonic() - started) * 1000:.0f}ms"
    except OSError as error:
        return False, str(error)


def profile_path(profile: str, filename: str) -> Path:
    try:
        normalized = profile_name(profile)
    except ValueError as error:
        raise DevError(str(error)) from error
    return ROOT / "profiles" / normalized / filename


def doctor_checks(
    settings: dict[str, str],
    network_config: dict[str, str],
    endpoint_payload: dict[str, Any],
) -> list[tuple[str, str, str, int]]:
    schema_version = endpoint_payload.get("schema_version")
    if schema_version != "robot_platform.endpoints.v1":
        raise DevError("profile endpoint map schema is not supported")
    definitions = endpoint_payload.get("doctor")
    if not isinstance(definitions, list) or not definitions:
        raise DevError("profile endpoint map has no doctor checks")

    checks: list[tuple[str, str, str, int]] = []
    for definition in definitions:
        if not isinstance(definition, dict):
            raise DevError("profile doctor check must be an object")
        name = str(definition.get("name") or "")
        scope = str(definition.get("scope") or "")
        host_key = str(definition.get("host_key") or "")
        port_key = str(definition.get("port_key") or "")
        default_port = definition.get("default_port")
        if not name or scope not in {"cloud", "edge", "robot"} or not host_key or not port_key:
            raise DevError(f"invalid profile doctor check: {definition}")
        host = settings.get(host_key) or network_config.get(host_key, "")
        if not host:
            raise DevError(f"missing doctor host setting: {host_key}")
        raw_port = settings.get(port_key) or network_config.get(port_key) or default_port
        try:
            port = int(raw_port)
        except (TypeError, ValueError) as error:
            raise DevError(f"invalid doctor port setting: {port_key}={raw_port!r}") from error
        if not 1 <= port <= 65535:
            raise DevError(f"doctor port out of range: {port_key}={port}")
        checks.append((scope, name, host, port))
    return checks


def doctor(only: set[str] | None = None, skip: set[str] | None = None, profile: str = "robot-dog") -> bool:
    try:
        normalized_profile = profile_name(profile)
    except ValueError as error:
        raise DevError(str(error)) from error
    settings = parse_env(profile_path(normalized_profile, "runtime.env"))
    config = parse_env(ROOT / "config" / "network.config")
    try:
        endpoint_payload = json.loads(
            profile_path(normalized_profile, "endpoints.json").read_text(encoding="utf-8")
        )
    except (OSError, json.JSONDecodeError) as error:
        raise DevError(f"invalid profile endpoint map: {error}") from error
    if not isinstance(endpoint_payload, dict):
        raise DevError("profile endpoint map must be a JSON object")
    checks = doctor_checks(settings, config, endpoint_payload)
    selected_groups = {"cloud", "edge", "robot"}
    if only:
        selected_groups &= only
    if skip:
        selected_groups -= skip
    if not selected_groups:
        raise DevError("no doctor scope selected")
    overall = True
    print("robot_platform doctor scope=" + ",".join(sorted(selected_groups)))
    for scope, name, host, port in checks:
        if scope not in selected_groups:
            continue
        ok, detail = tcp_reachable(host, port)
        overall &= ok
        print(f"  {name:16} {'PASS' if ok else 'FAIL'} {host}:{port} ({detail})")
    return overall


def start_robot_dog(components: set[str], dry_run: bool) -> int:
    config_path = profile_path("robot-dog", "runtime.env")
    commands: list[tuple[str, list[str]]] = []
    if "state" in components:
        commands.append(("state", [sys.executable, str(ROOT / "bridge" / "robot_dog_state_bridge.py"), "--config", str(config_path), "--interval", "10"]))
    if "video" in components:
        commands.append(("video", [sys.executable, str(ROOT / "bridge" / "robot_dog_video_bridge.py"), "--config", str(config_path)]))
    edge_command: list[str] | None = None
    if "edge" in components:
        settings = parse_env(config_path)
        key = os.environ.get("EDGE_SSH_KEY")
        user = os.environ.get("EDGE_SSH_USER", "nvidia")
        home = os.environ.get("EDGE_HOME", "/home/nvidia/edge_infer")
        if not key:
            raise DevError("EDGE_SSH_KEY is required when starting the edge component")
        edge_command = ["ssh", "-i", str(Path(key).expanduser()), f"{user}@{settings['EDGE_IP']}", f"cd {sh_quote(home)} && sudo bash scripts/start.sh --mode cloud"]

    if not commands and edge_command is None:
        raise DevError("no component selected")

    if dry_run:
        for name, command in commands:
            print(f"[{name}] {' '.join(command)}")
        if edge_command:
            print(f"[edge] {' '.join(edge_command)}")
        return 0

    processes: list[tuple[str, subprocess.Popen[Any]]] = []
    try:
        for name, command in commands:
            print(f"starting {name}: {' '.join(command)}")
            processes.append((name, subprocess.Popen(command, cwd=str(ROOT))))
        if edge_command:
            print(f"starting edge: {' '.join(edge_command)}")
            processes.append(("edge", subprocess.Popen(edge_command, cwd=str(ROOT))))
        while True:
            for name, process in processes:
                code = process.poll()
                if code is not None:
                    raise DevError(f"{name} exited with code {code}")
            time.sleep(1.0)
    except KeyboardInterrupt:
        print("stopping components...")
        return 0
    finally:
        for _name, process in processes:
            if process.poll() is None:
                process.terminate()
        deadline = time.monotonic() + 5.0
        while time.monotonic() < deadline and any(process.poll() is None for _name, process in processes):
            time.sleep(0.1)
        for _name, process in processes:
            if process.poll() is None:
                process.kill()


def sh_quote(value: str) -> str:
    return "'" + value.replace("'", "'\"'\"'") + "'"


def simulate(args: argparse.Namespace) -> int:
    sys.path.insert(0, str(ROOT / "tools"))
    from state_simulator import build_state

    for sequence in range(args.count):
        state = build_state(
            args.device_id,
            args.kind,
            sequence,
            not args.offline,
            frozenset(args.fault),
        )
        print(json.dumps(state, ensure_ascii=False, separators=(",", ":")), flush=True)
        if sequence + 1 < args.count:
            time.sleep(args.interval)
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="dev", description=__doc__)
    parser.add_argument("--version", action="version", version=f"robot_platform dev {VERSION}")
    subparsers = parser.add_subparsers(dest="command", required=True)

    new_parser = subparsers.add_parser("new", help="generate a plugin or adapter project")
    new_parser.add_argument("type", choices=["plugin", "adapter"])
    new_parser.add_argument("name")
    new_parser.add_argument("--dest", type=Path, default=Path.cwd(), help="destination parent directory")

    validate_parser = subparsers.add_parser("validate-state", help="validate state files or directories")
    validate_parser.add_argument("paths", nargs="+", help="JSON files, directories, or - for stdin")

    contracts_parser = subparsers.add_parser(
        "validate-contracts", help="validate Video Relay / modelRuntime contracts, examples, docs and static guards"
    )
    contracts_parser.add_argument("--skip-siblings", action="store_true", help="skip read-only sibling repo scan")

    doctor_parser = subparsers.add_parser("doctor", help="check configured cloud, edge, and vehicle endpoints")
    doctor_parser.add_argument(
        "--only",
        help="comma-separated scope: cloud,edge,robot",
    )
    doctor_parser.add_argument(
        "--skip",
        help="comma-separated scope to skip, for example robot while it is charging",
    )
    doctor_parser.add_argument("--profile", default="robot-dog", help="carrier profile name")

    start_parser = subparsers.add_parser("start", help="manually start selected robot-dog components")
    start_parser.add_argument("--profile", choices=["robot-dog"], default="robot-dog")
    start_parser.add_argument("--components", default="state", help="comma-separated: state,video,edge")
    start_parser.add_argument("--dry-run", action="store_true")

    simulator_parser = subparsers.add_parser("simulate", help="generate valid state v1 snapshots")
    simulator_parser.add_argument("--device-id", default="simulated_001")
    simulator_parser.add_argument("--kind", default="robot_dog", choices=["robot_dog", "vehicle", "drone", "other"])
    simulator_parser.add_argument("--count", type=int, default=1)
    simulator_parser.add_argument("--interval", type=float, default=1.0)
    simulator_parser.add_argument("--offline", action="store_true")
    simulator_parser.add_argument("--fault", action="append", default=[], choices=["collector", "video", "ai", "positioning", "battery"])
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        if args.command == "new":
            destination = args.dest.expanduser().resolve() / f"{slugify(args.name)}-{args.type}"
            created = render_project(args.type, args.name, destination)
            print(f"created {created}")
            return 0
        if args.command == "validate-state":
            return 0 if validate_states(args.paths) else 1
        if args.command == "validate-contracts":
            cmd = [sys.executable, str(ROOT / "scripts" / "validate_video_relay_contracts.py")]
            if args.skip_siblings:
                cmd.append("--skip-siblings")
            return subprocess.run(cmd, check=False).returncode
        if args.command == "doctor":
            scopes = {"cloud", "edge", "robot"}
            only = parse_scope(args.only, scopes) if args.only else None
            skip = parse_scope(args.skip, scopes) if args.skip else None
            return 0 if doctor(only, skip, args.profile) else 1
        if args.command == "start":
            components = {item.strip() for item in args.components.split(",") if item.strip()}
            allowed = {"state", "video", "edge"}
            unknown = components - allowed
            if unknown:
                raise DevError(f"unknown components: {', '.join(sorted(unknown))}")
            return start_robot_dog(components, args.dry_run)
        if args.command == "simulate":
            if args.count < 1:
                raise DevError("--count must be >= 1")
            if args.interval < 0:
                raise DevError("--interval must be >= 0")
            return simulate(args)
        parser.error(f"unknown command: {args.command}")
    except DevError as error:
        print(f"error: {error}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
