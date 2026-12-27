"""Video Relay / modelRuntime 契约与部署 QA 完整性测试（CI 自动执行）。

覆盖：schema/示例/文档示例一致性、阈值边界、单主显示、内容指纹、ACK 状态机、
能力协商软编兜底、SLAM 服务档案隔离、部署 QA 用例完整性。
视频中继 M1-M6 里程碑清单已随设计文档归档（docs/archive/qa-video-relay/），不再作为现役清单校验。
"""

from __future__ import annotations

import importlib.util
import json
import sys
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location(
    "validate_video_relay_contracts", ROOT / "scripts" / "validate_video_relay_contracts.py"
)
validator = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = validator
_spec.loader.exec_module(validator)


def make_payload(thresholds: dict) -> dict:
    return {
        "schemaVersion": 3,
        "deviceId": "device-test",
        "inferenceTasks": [
            {
                "taskId": "task-1",
                "channelId": "frontColor",
                "pluginKey": "instance_seg",
                "enabled": True,
                "modelRuntime": {
                    "primaryDisplay": True,
                    "thresholds": thresholds,
                    "eventPolicy": {"mode": "aggregate"},
                },
            }
        ],
    }


class ContractSuiteTests(unittest.TestCase):
    """端到端跑校验器主流程（--skip-siblings 适配独立 CI 检出）。"""

    def test_full_contract_suite_passes(self):
        code = validator.main(["--skip-siblings"])
        self.assertEqual(0, code, "契约校验主流程必须 PASS")


class ThresholdBoundaryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.validators, _ = validator.load_registry()

    def _errors(self, payload):
        return list(self.validators["edge_config_v3"].iter_errors(payload))

    def test_lower_and_upper_bounds_accepted(self):
        self.assertEqual([], self._errors(make_payload({"person": 0.05})))
        self.assertEqual([], self._errors(make_payload({"person": 0.95})))

    def test_out_of_bounds_rejected(self):
        for bad in (0.04, 0.96, 1.0, 0.0):
            errors = self._errors(make_payload({"person": bad}))
            self.assertTrue(errors, f"阈值 {bad} 必须被拒绝")


class AckStateMachineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.validators, _ = validator.load_registry()

    def _ack(self, status, with_errors):
        doc = {
            "schema": "robot_platform.config_ack.v1",
            "version": "a" * 64,
            "status": status,
            "appliedAt": "2026-11-18T10:00:00+08:00",
        }
        if with_errors:
            doc["errors"] = [{"code": "THRESHOLD_OUT_OF_RANGE", "message": "越界"}]
        return doc

    def test_partial_and_failed_require_errors(self):
        for status in ("PARTIAL", "FAILED"):
            errors = list(self.validators["config_ack_v1"].iter_errors(self._ack(status, False)))
            self.assertTrue(errors, f"{status} 无 errors 必须被拒绝")
            self.assertFalse(list(self.validators["config_ack_v1"].iter_errors(self._ack(status, True))))

    def test_applied_does_not_require_errors(self):
        self.assertFalse(list(self.validators["config_ack_v1"].iter_errors(self._ack("APPLIED", False))))


class CapabilityNegotiationTests(unittest.TestCase):
    def test_soft_encoder_fallback_required_when_no_hardware_encoder(self):
        cap = json.loads(
            (ROOT / "protocol" / "examples" / "video-relay" / "video_capability_jetson_orin_nano.json")
            .read_text(encoding="utf-8")
        )
        self.assertEqual(0, cap["hardwareEncoderBudget"])
        self.assertGreaterEqual(cap["softwareEncoderBudget"], 1)
        self.assertIn(3, cap["supportedConfigSchema"])
        broken = dict(cap, softwareEncoderBudget=0)
        self.assertTrue(validator.capability_semantic_errors(broken))


class ProfileIsolationTests(unittest.TestCase):
    def test_slam_profile_must_not_depend_on_video_relay(self):
        profile = json.loads(
            (ROOT / "protocol" / "examples" / "video-relay" / "video_service_profile_slam.invalid.json")
            .read_text(encoding="utf-8")
        )
        self.assertTrue(validator.profile_semantic_errors(profile))

    def test_video_relay_profile_passes(self):
        profile = json.loads(
            (ROOT / "protocol" / "examples" / "video-relay" / "video_service_profile_robotdog-video-relay.json")
            .read_text(encoding="utf-8")
        )
        self.assertEqual([], validator.profile_semantic_errors(profile))


class FingerprintAndStreamTests(unittest.TestCase):
    def test_canonical_fingerprint_is_key_order_insensitive(self):
        a = {"schemaVersion": 3, "deviceId": "d", "videoRelay": {"enabled": True, "aiFeed": {"mode": "disabled"}}}
        b = {"videoRelay": {"aiFeed": {"mode": "disabled"}, "enabled": True}, "deviceId": "d", "schemaVersion": 3}
        self.assertEqual(validator.canonical_fingerprint(a), validator.canonical_fingerprint(b))

    def test_aifeed_stream_key_must_be_declared(self):
        payload = {
            "schemaVersion": 3,
            "deviceId": "d",
            "videoRelay": {
                "enabled": True,
                "streams": [{"key": "frontColor", "source": "color"}],
                "aiFeed": {"mode": "loopback", "streamKey": "unknownStream"},
                "webrtc": {"maxSessions": 1},
            },
        }
        errors = validator.semantic_errors(payload, fingerprint_check=False)
        self.assertTrue(any("streamKey" in e for e in errors))

    def test_framebus_endpoint_semantics(self):
        payload = {
            "schemaVersion": 3,
            "deviceId": "d",
            "channels": [{"channelId": "frontColor", "streamKey": "frontColor", "enabled": True}],
            "videoRelay": {
                "enabled": True,
                "aiFeed": {
                    "mode": "framebus",
                    "streamKey": "frontColor",
                    "endpoint": "framebus://posix/frontColor",
                },
                "webrtc": {"maxSessions": 1},
            },
        }
        self.assertEqual([], validator.semantic_errors(payload, fingerprint_check=False))

        mismatch = json.loads(json.dumps(payload))
        mismatch["videoRelay"]["aiFeed"]["endpoint"] = "framebus://posix/depth"
        self.assertTrue(
            any("endpoint" in error for error in validator.semantic_errors(mismatch, fingerprint_check=False))
        )

        loopback = json.loads(json.dumps(payload))
        loopback["videoRelay"]["aiFeed"]["mode"] = "loopback"
        self.assertTrue(
            any("endpoint" in error for error in validator.semantic_errors(loopback, fingerprint_check=False))
        )

    def test_loopback_127_0_0_1_is_allowed_but_private_ip_rejected(self):
        good = {"url": "rtmp://127.0.0.1:${port}/stream"}
        bad = {"url": "rtmp://192.0.2.10:1935/stream"}
        self.assertEqual([], validator.find_hardcoded_ips(good))
        self.assertTrue(validator.find_hardcoded_ips(bad))


class DeploymentQaIntegrityTests(unittest.TestCase):
    # 部署问答用例与演练记录属内部件，不随本仓公开；文件缺席时跳过，档案仓内照常核对
    def setUp(self):
        for name in ("deployment-qa-cases.json", "new-machine-deployment-drill.md"):
            path = ROOT / "qa" / "deployment" / name
            if not path.exists():
                self.skipTest(f"{path.relative_to(ROOT)} 不在本仓，跳过")

    def test_qa_cases_complete(self):
        data = json.loads(
            (ROOT / "qa" / "deployment" / "deployment-qa-cases.json").read_text(encoding="utf-8")
        )
        cases = data["cases"]
        self.assertGreaterEqual(len(cases), 12)
        ids = [c["id"] for c in cases]
        self.assertEqual(len(ids), len(set(ids)))
        for c in cases:
            for field in ("title", "platform", "deploymentMode", "preconditions", "steps", "expected"):
                self.assertTrue(c.get(field), f"{c['id']} 缺少 {field}")
            self.assertIn(c["platform"], {"linux", "windows", "both"})
            self.assertIn(c["deploymentMode"], {"image", "git", "both"})

    def test_drill_covers_windows_restart_failure_modes(self):
        text = (ROOT / "qa" / "deployment" / "new-machine-deployment-drill.md").read_text(encoding="utf-8")
        for keyword in ("PostgreSQL", "WAL", "worker", "force-recreate", "portproxy", "nginx", "Linux", "Windows"):
            self.assertIn(keyword, text)


if __name__ == "__main__":
    unittest.main()
