import json
import os
import sys
import tempfile
import argparse
import unittest
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "bridge"))

from robot_dog_state_bridge import (  # noqa: E402
    build_cloud_heartbeat,
    collect_readonly_snapshot,
    load_settings,
    parse_args,
    parse_env_file,
)
from bridge_config import ConfigurationError, load_endpoint_map  # noqa: E402


class RobotDogStateBridgeTests(unittest.TestCase):
    def test_snapshot_preserves_safety_and_subsystems(self):
        results = {
            "health": ({"status": "disconnected", "collectorConnected": True, "ctrlAuthority": False}, None),
            "platform": ({"status": "healthy", "uptimeSeconds": 123}, None),
            "readiness": (
                {
                    "commandOutputBlocked": True,
                    "summary": {
                        "robotConnected": False,
                        "safety": {"motionAllowed": False, "blockers": ["SDK_AUTHORITY_NOT_GRANTED"]},
                    },
                },
                None,
            ),
            "telemetry": ({"connected": True, "dataAgeMs": 321, "ctrlAuthority": False}, None),
            "video": ({"online": True, "preferredStream": "color", "streams": ["color"]}, None),
            "ai": ({"online": True, "enabled": True, "model": "yolov8s-seg.pt", "mode": "yolo"}, None),
            "gnss": ({"online": False, "fixLabel": "无定位"}, None),
            "autonomy": (
                {
                    "enabled": True,
                    "dryRun": False,
                    "bridge": {"nav2Available": True, "odomAgeMs": 12.5},
                    "slam": {"trackingState": "tracking"},
                },
                None,
            ),
        }
        state = collect_readonly_snapshot("robot_dog_001", results)
        self.assertEqual("robot_platform.state.v1", state["schema_version"])
        self.assertTrue(state["online"])
        self.assertFalse(state["safety"]["motion_allowed"])
        self.assertIn("SDK_AUTHORITY_NOT_GRANTED", state["safety"]["blockers"])
        self.assertIn("ROBOT_NOT_CONNECTED", state["safety"]["blockers"])
        self.assertEqual(["color"], state["video"]["streams"])
        self.assertTrue(state["positioning"]["slam"]["tracking"])
        self.assertEqual([], state["errors"])

    def test_cloud_heartbeat_is_read_only_compatibility_payload(self):
        state = {
            "device_id": "robot_dog_001",
            "observed_at": "2026-11-10T12:00:00.000Z",
            "ai": {"model": "yolov8s-seg.pt"},
            "runtime": {"uptime_seconds": 123},
        }
        heartbeat = build_cloud_heartbeat(state, "Robot Dog 001", "192.0.2.30")
        self.assertEqual("robot_dog_001", heartbeat["device_id"])
        self.assertEqual("ROBOT_DOG", heartbeat["device_type"])
        self.assertEqual("yolov8s-seg.pt", heartbeat["model_id"])
        self.assertNotIn("commands", heartbeat)

    def test_snapshot_supports_readiness_v2_top_level_safety(self):
        results = {
            "health": ({"status": "disconnected", "ctrlAuthority": False}, None),
            "platform": ({"status": "healthy"}, None),
            "readiness": (
                {
                    "summary": {"robotConnected": False},
                    "safety": {
                        "motionAllowed": False,
                        "blockers": ["ROBOT_TELEMETRY_STALE", "SDK_AUTHORITY_NOT_GRANTED"],
                    },
                },
                None,
            ),
            "telemetry": ({"connected": True, "dataAgeMs": 100, "ctrlAuthority": False}, None),
            "video": ({"online": True, "streams": ["color"]}, None),
            "ai": ({"online": True}, None),
            "gnss": ({"online": False}, None),
            "autonomy": ({}, None),
        }
        state = collect_readonly_snapshot("robot_dog_001", results)
        self.assertFalse(state["safety"]["motion_allowed"])
        self.assertIn("ROBOT_TELEMETRY_STALE", state["safety"]["blockers"])
        self.assertIn("SDK_AUTHORITY_NOT_GRANTED", state["safety"]["blockers"])

    def test_parse_env_file_ignores_comments_and_blank_lines(self):
        path = ROOT / "profiles" / "robot-dog" / "runtime.env.example"
        values = parse_env_file(str(path))
        self.assertEqual("robot-dog", values["ROBOT_PLATFORM_PROFILE"])
        self.assertEqual("<device-id>", values["DEVICE_ID"])

    def test_state_settings_have_no_builtin_site_address(self):
        with tempfile.TemporaryDirectory() as temporary:
            runtime = Path(temporary) / "runtime.env"
            runtime.write_text(
                "\n".join(
                    [
                        "ROBOT_PLATFORM_PROFILE=robot-dog",
                        "CLOUD_API_BASE_URL=http://cloud.local:8081/api/v1",
                        "ROBOT_BACKEND_URL=http://carrier.local:3581",
                        "DEVICE_ID=robot_dog_001",
                    ]
                ),
                encoding="utf-8",
            )
            with patch.dict(os.environ, {}, clear=True):
                settings = load_settings(parse_args(["--config", str(runtime)]))
        self.assertEqual("http://cloud.local:8081/api/v1", settings["CLOUD_API_BASE_URL"])
        self.assertEqual("http://carrier.local:3581", settings["ROBOT_BACKEND_URL"])
        self.assertIn("robot-dog", settings["ROBOT_ENDPOINT_MAP_PATH"])

    def test_state_settings_fail_closed_when_required_configuration_is_missing(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaisesRegex(ConfigurationError, "CLOUD_API_BASE_URL"):
                load_settings(argparse.Namespace(config=None))

    def test_state_settings_reject_invalid_ip_and_placeholders(self):
        base = {
            "CLOUD_API_BASE_URL": "http://cloud.local:8081/api/v1",
            "ROBOT_BACKEND_URL": "http://carrier.local:3581",
            "DEVICE_ID": "robot_dog_001",
        }
        # 999.168.0.1 是故意写出的非法地址（八位组越界），用例断言它被拒绝
        for setting, value in (
            ("ROBOT_BACKEND_URL", "http://999.168.0.1:3581"),
            ("CLOUD_API_BASE_URL", "http://<cloud-ip>:8081/api/v1"),
            ("CLOUD_API_BASE_URL", "ftp://cloud.local:8081/api/v1"),
            ("ROBOT_BACKEND_URL", "http://carrier.local:not-a-port"),
        ):
            with tempfile.TemporaryDirectory() as temporary:
                runtime = Path(temporary) / "runtime.env"
                payload = dict(base)
                payload[setting] = value
                runtime.write_text(
                    "\n".join(f"{key}={item}" for key, item in payload.items()), encoding="utf-8"
                )
                with patch.dict(os.environ, {}, clear=True):
                    with self.assertRaisesRegex(ConfigurationError, setting):
                        load_settings(parse_args(["--config", str(runtime)]))

    def test_robot_dog_endpoint_mapping_is_loaded_from_profile_data(self):
        endpoints = load_endpoint_map(ROOT / "profiles" / "robot-dog" / "endpoints.json")
        self.assertEqual("/api/v1/platform/health", endpoints["state"]["platform"])
        self.assertEqual("/api/system/readiness", endpoints["state"]["readiness"])
        self.assertEqual("/edge/heartbeat", endpoints["cloud"]["heartbeat"])

    def test_bridge_scripts_do_not_embed_site_ip_addresses(self):
        for script in (ROOT / "bridge").glob("*.py"):
            source = script.read_text(encoding="utf-8")
            self.assertNotRegex(source, r"\b(?:\d{1,3}\.){3}\d{1,3}\b", f"unexpected IP in {script}")


if __name__ == "__main__":
    unittest.main()
