import sys
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_offline_bundle import is_excluded, source_files  # noqa: E402


class OfflineBundleTests(unittest.TestCase):
    def test_bundle_excludes_secrets_models_and_generated_artifacts(self):
        self.assertTrue(is_excluded(ROOT / ".git" / "config"))
        self.assertTrue(is_excluded(ROOT / "models" / "demo.pt"))
        self.assertTrue(is_excluded(ROOT / ".env"))
        self.assertTrue(is_excluded(ROOT / "profiles" / "robot-dog" / "runtime.env"))
        self.assertTrue(is_excluded(ROOT / "private.pem"))
        self.assertFalse(is_excluded(ROOT / "tools" / "dev.py"))

    def test_bundle_contains_manuals_protocol_templates_and_cli(self):
        relative = {path.relative_to(ROOT).as_posix() for path in source_files()}
        for required in (
            "README.md",
            "requirements-dev.txt",
            "tools/dev.py",
            "tools/state_simulator.py",
            "protocol/schemas/robot_platform_state_v1.json",
            "profiles/robot-dog/endpoints.json",
            "templates/plugin/plugin.py",
            "templates/adapter/adapter.py",
            "docs/manuals/08-兼容性矩阵.md",
            "release/manifest.json",
            "release/acceptance-record-template.md",
        ):
            self.assertIn(required, relative)


if __name__ == "__main__":
    unittest.main()
