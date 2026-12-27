import json
import sys
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

from adapter import ReadonlyAdapter  # noqa: E402


class AdapterTemplateTests(unittest.TestCase):
    def test_offline_vehicle_is_safe_and_schema_shaped(self):
        adapter = ReadonlyAdapter({})
        state = adapter.collect()
        self.assertEqual("robot_platform.state.v1", state["schema_version"])
        self.assertFalse(state["safety"]["motion_allowed"])
        self.assertTrue(state["safety"]["command_output_blocked"])
        self.assertIn("VEHICLE_HEALTH_UNAVAILABLE", state["safety"]["blockers"])


if __name__ == "__main__":
    unittest.main()
