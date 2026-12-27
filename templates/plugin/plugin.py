#!/usr/bin/env python3
"""Read-only algorithm plugin template for robot_platform."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any


class {{PLUGIN_CLASS}}:
    VERSION = "0.1.0"

    def __init__(self) -> None:
        self.initialized = False
        self.classes: list[str] = []
        self.threshold = 0.5

    def initialize(self, metadata: dict[str, Any]) -> None:
        self.classes = [str(item) for item in metadata.get("classes", [])]
        threshold = float(metadata.get("default_threshold", self.threshold))
        if not 0.0 <= threshold <= 1.0:
            raise ValueError("threshold must be in [0, 1]")
        self.threshold = threshold
        self.initialized = True

    def process(self, frame: bytes) -> dict[str, Any]:
        if not self.initialized:
            raise RuntimeError("call initialize before process")
        if not isinstance(frame, (bytes, bytearray, memoryview)):
            raise TypeError("frame must be binary image bytes")
        # Replace this pass-through with model inference.
        return {
            "schema_version": "robot_platform.inference.v1",
            "engine": "{{PLUGIN_SLUG}}",
            "frame_bytes": len(frame),
            "detections": [],
            "threshold": self.threshold,
        }

    def shutdown(self) -> None:
        self.initialized = False


def main() -> int:
    plugin = {{PLUGIN_CLASS}}()
    metadata = json.loads((Path(__file__).with_name("plugin.json")).read_text(encoding="utf-8"))
    plugin.initialize(metadata)
    result = plugin.process(b"template-frame")
    print(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
    plugin.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
