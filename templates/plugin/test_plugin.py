import json
import sys
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

import plugin  # noqa: E402


class PluginTemplateTests(unittest.TestCase):
    def test_plugin_returns_empty_read_only_result(self):
        metadata = json.loads((ROOT / "plugin.json").read_text(encoding="utf-8"))
        instance = getattr(plugin, "{{PLUGIN_CLASS}}")()
        instance.initialize(metadata)
        result = instance.process(b"fake-frame")
        self.assertEqual("robot_platform.inference.v1", result["schema_version"])
        self.assertEqual([], result["detections"])


if __name__ == "__main__":
    unittest.main()
