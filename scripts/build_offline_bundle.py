#!/usr/bin/env python3
"""Build a deterministic commercial offline bundle for robot_platform."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_EXCLUDE_DIRS = {".git", "__pycache__", ".pytest_cache", "dist", ".venv", "venv"}
DEFAULT_EXCLUDE_SUFFIXES = {".pyc", ".pyo", ".log", ".pt", ".onnx", ".engine", ".zip"}
SECRET_NAME_PARTS = {"id_rsa", "id_ed25519", ".pem", ".key", ".kdbx"}


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def git_commit() -> str:
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "HEAD"],
            cwd=str(ROOT),
            text=True,
            stderr=subprocess.DEVNULL,
        ).strip()
    except Exception:
        return "unknown"


def is_excluded(path: Path) -> bool:
    relative_parts = path.relative_to(ROOT).parts
    if any(part in DEFAULT_EXCLUDE_DIRS for part in relative_parts[:-1]):
        return True
    name = path.name.lower()
    if path.suffix.lower() in DEFAULT_EXCLUDE_SUFFIXES:
        return True
    if name == ".env" or (name.startswith(".env.") and not name.endswith(".example")):
        return True
    if name == "runtime.env":
        return True
    if any(part in name for part in SECRET_NAME_PARTS):
        return True
    return False


def source_files() -> list[Path]:
    return sorted(path for path in ROOT.rglob("*") if path.is_file() and not is_excluded(path))


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def run_release_tests() -> None:
    subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", "tests", "-v"], cwd=str(ROOT), check=True)


def build_bundle(version: str, output: Path, skip_tests: bool) -> tuple[Path, str, int]:
    if not version or not version[0].isdigit():
        raise ValueError("version must start with a digit, for example 1.0.0")
    if output.exists():
        raise FileExistsError(f"output already exists: {output}")
    if not skip_tests:
        run_release_tests()

    files = source_files()
    manifest = {
        "schema_version": "robot_platform.offline-bundle.v1",
        "product": "robot_platform",
        "version": version,
        "created_at": utc_now(),
        "git_commit": git_commit(),
        "python_requirement": ">=3.9",
        "entrypoints": {
            "cli": "tools/dev.py",
            "state_simulator": "tools/state_simulator.py",
            "network_sync": "scripts/sync_network_config.py",
        },
        "documentation": "docs/manuals/README.md",
        "release_manifest": "release/manifest.json",
        "dependencies": {
            "python_dev": "requirements-dev.txt",
            "spatial_platform": "see docs/manuals/08-兼容性矩阵.md",
            "edge_infer": "see docs/manuals/08-兼容性矩阵.md",
            "robotdog_runtime": "see docs/manuals/08-兼容性矩阵.md",
        },
        "security": {
            "contains_private_keys": False,
            "contains_dotenv_files": False,
            "contains_model_weights": False,
        },
        "file_count": len(files) + 1,
    }

    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(output.suffix + ".tmp")
    with zipfile.ZipFile(temporary, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in files:
            archive.write(path, path.relative_to(ROOT).as_posix())
        archive.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    temporary.replace(output)
    digest = sha256_file(output)
    sidecar = output.with_suffix(output.suffix + ".sha256")
    sidecar.write_text(f"{digest}  {output.name}\n", encoding="ascii")
    return output, digest, len(files) + 1


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", required=True)
    parser.add_argument("--output", type=Path, default=None)
    parser.add_argument("--skip-tests", action="store_true")
    args = parser.parse_args(argv)
    if args.output is None:
        args.output = ROOT / "dist" / f"robot_platform_{args.version}_offline.zip"
    return args


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        output, digest, count = build_bundle(args.version, args.output.resolve(), args.skip_tests)
    except (ValueError, FileExistsError, subprocess.CalledProcessError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    print(f"bundle={output}")
    print(f"files={count}")
    print(f"sha256={digest}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
