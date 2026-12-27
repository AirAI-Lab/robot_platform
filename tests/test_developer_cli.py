import json
import sys
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

import dev  # noqa: E402
from state_simulator import build_state  # noqa: E402


class DeveloperCliTests(unittest.TestCase):
    def test_state_simulator_generates_schema_valid_safe_snapshot(self):
        state = build_state("simulated_001", "vehicle", 3)
        self.assertEqual("robot_platform.state.v1", state["schema_version"])
        self.assertTrue(state["safety"]["motion_allowed"])
        self.assertEqual([], state["safety"]["blockers"])
        self.assertTrue(dev.validate_states([str(ROOT / "protocol" / "examples" / "robot_dog_state.json")]))

    def test_offline_simulator_disables_motion(self):
        state = build_state("simulated_001", "drone", 4, online=False)
        self.assertFalse(state["online"])
        self.assertFalse(state["safety"]["motion_allowed"])
        self.assertIn("SIMULATED_DEVICE_OFFLINE", state["safety"]["blockers"])

    def test_plugin_template_renders_executable_project(self):
        with tempfile.TemporaryDirectory() as temporary:
            destination = Path(temporary) / "generated-plugin"
            created = dev.render_project("plugin", "Fire Smoke", destination)
            source = (created / "plugin.py").read_text(encoding="utf-8")
            metadata = json.loads((created / "plugin.json").read_text(encoding="utf-8"))
            self.assertIn("class FireSmokePlugin", source)
            self.assertEqual("fire-smoke", metadata["slug"])
            self.assertEqual("Fire Smoke", metadata["name"])
            self.assertNotIn("{{", source)

    def test_adapter_template_renders_safe_project(self):
        with tempfile.TemporaryDirectory() as temporary:
            created = dev.render_project("adapter", "Patrol Vehicle", Path(temporary) / "patrol-vehicle")
            source = (created / "adapter.py").read_text(encoding="utf-8")
            self.assertIn('self.device_id = settings.get("DEVICE_ID", "patrol-vehicle_001")', source)
            self.assertNotIn("{{", source)

    def test_slugify_rejects_unsafe_name(self):
        with self.assertRaises(dev.DevError):
            dev.slugify("1bad/name")

    def test_doctor_scope_parser_rejects_unknown_scope(self):
        self.assertEqual({"cloud", "edge"}, dev.parse_scope("cloud,edge", {"cloud", "edge", "robot"}))
        with self.assertRaises(dev.DevError):
            dev.parse_scope("cloud,vehicle", {"cloud", "edge", "robot"})

    def test_doctor_checks_are_loaded_from_profile_endpoint_map(self):
        endpoint_payload = json.loads(
            (ROOT / "profiles" / "robot-dog" / "endpoints.json").read_text(encoding="utf-8")
        )
        checks = dev.doctor_checks(
            {"CLOUD_IP": "cloud.local"},
            {"EDGE_IP": "edge.local", "ROBOT_IP": "carrier.local"},
            endpoint_payload,
        )
        self.assertIn(("cloud", "cloud-api", "cloud.local", 8081), checks)
        self.assertIn(("edge", "edge-ssh", "edge.local", 22), checks)
        self.assertIn(("robot", "robot-camera", "carrier.local", 8091), checks)

    def test_profile_path_rejects_traversal_and_unsafe_names(self):
        self.assertEqual(
            ROOT / "profiles" / "robot-dog" / "runtime.env",
            dev.profile_path("robot-dog", "runtime.env"),
        )
        for unsafe in ("../robot-dog", "Robot-Dog", "robot_dog/other"):
            with self.assertRaises(dev.DevError):
                dev.profile_path(unsafe, "runtime.env")


if __name__ == "__main__":
    unittest.main()
