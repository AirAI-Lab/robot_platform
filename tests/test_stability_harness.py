import json
import math
import argparse
import tempfile
import subprocess
import sys
import unittest
import time
from datetime import timedelta
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
HARNESS = ROOT / "qa" / "stability" / "run_stability.py"
BASELINE = ROOT / "qa" / "stability" / "baseline.json"
MATRIX = ROOT / "qa" / "stability" / "test_matrix.csv"


class StabilityHarnessTests(unittest.TestCase):
    def test_duration_parser_accepts_units_and_rejects_invalid_value(self):
        sys.path.insert(0, str(HARNESS.parent))
        import run_stability

        self.assertEqual(run_stability.parse_duration("30s"), 30)
        self.assertEqual(run_stability.parse_duration("15m"), 900)
        self.assertEqual(run_stability.parse_duration("3d"), 3 * 86400)
        with self.assertRaises(run_stability.StabilityError):
            run_stability.parse_duration("soon")

    def test_percentile_and_timestamp_helpers(self):
        sys.path.insert(0, str(HARNESS.parent))
        import run_stability

        self.assertEqual(run_stability.percentile([1, 2, 3, 4, 5], 0.95), 5)
        parsed = run_stability.parse_timestamp([2026, 11, 14, 5, 30, 0])
        self.assertIsNotNone(parsed)
        self.assertIsNotNone(run_stability.timestamp_age_seconds(parsed.isoformat(), parsed))
        future = parsed.timestamp() + 60
        self.assertEqual(
            run_stability.timestamp_skew_seconds(parsed.isoformat(), run_stability.datetime.fromtimestamp(future, run_stability.timezone.utc)),
            -60.0,
        )

    def test_future_timestamp_cannot_be_clamped_to_zero_age(self):
        sys.path.insert(0, str(HARNESS.parent))
        import run_stability

        future = run_stability.utc_now() + timedelta(seconds=61)
        self.assertEqual(run_stability.timestamp_age_seconds(future.isoformat()), 0.0)
        self.assertGreater(run_stability.timestamp_skew_seconds(future.isoformat()), 60.0)

    def test_flv_parser_reads_timestamps(self):
        sys.path.insert(0, str(HARNESS.parent))
        import run_stability

        def tag(timestamp: int, payload: bytes = b"x") -> bytes:
            lower = timestamp & 0xFFFFFF
            extended = (timestamp >> 24) & 0xFF
            header = bytes([9, len(payload) >> 16, (len(payload) >> 8) & 255, len(payload) & 255,
                            lower >> 16, (lower >> 8) & 255, lower & 255, extended, 0, 0, 0])
            previous = len(header + payload).to_bytes(4, "big")
            return header + payload + previous

        data = b"FLV\x01\x05\x00\x00\x00\x09" + b"\x00\x00\x00\x00" + tag(0) + tag(900) + tag(1800)
        self.assertEqual(run_stability.parse_flv_timestamps(data), [0, 900, 1800])

    def test_baseline_has_smoke_and_72h_gates_and_no_site_ip(self):
        payload = json.loads(BASELINE.read_text(encoding="utf-8"))
        self.assertEqual(payload["schema_version"], "robot_platform.stability.baseline.v1")
        self.assertIn("smoke", payload["thresholds"])
        self.assertIn("soak72h", payload["thresholds"])
        text = BASELINE.read_text(encoding="utf-8")
        self.assertNotIn("192.168.", text)
        self.assertIn("cloud_db_row_growth_max_per_hour", payload["thresholds"]["soak72h"])
        self.assertGreaterEqual(payload["thresholds"]["soak72h"]["required_ticks"], 17280)
        self.assertGreaterEqual(payload["thresholds"]["soak72h"]["required_wall_clock_seconds"], 259200)
        self.assertIn("clock_skew_max_seconds", payload["thresholds"]["smoke"])
        self.assertIn("image_consistency_samples_min", payload["thresholds"]["soak72h"])

    def test_baseline_contract_gates_have_thresholds_and_report_fields(self):
        payload = json.loads(BASELINE.read_text(encoding="utf-8"))
        gates = payload["contract_gates"]
        required = {
            "auth_on", "cloud_dispatch", "process_group", "result_stream", "scenario",
            "ota", "retention", "zlm", "clock", "resource", "multi_instance",
            "frontend", "migration", "performance",
        }
        self.assertTrue(required.issubset(gates))
        for name, gate in gates.items():
            with self.subTest(gate=name):
                self.assertIn("thresholds", gate)
                self.assertIn("report_fields", gate)
                self.assertGreater(len(gate["report_fields"]), 0)

    def test_harness_dry_run_is_config_valid_only_without_touching_product(self):
        with tempfile.TemporaryDirectory() as temporary:
            output = Path(temporary) / "report"
            result = subprocess.run(
                [sys.executable, str(HARNESS), "--dry-run", "--duration", "1s", "--output", str(output)],
                capture_output=True,
                text=True,
                encoding="utf-8",
                timeout=20,
            )
            self.assertEqual(0, result.returncode, result.stderr)
            summary = json.loads((output / "summary.json").read_text(encoding="utf-8"))
            self.assertEqual(summary["result"], "CONFIG_VALID_ONLY")
            self.assertNotEqual(summary["result"], "PASS")
            self.assertTrue(summary["dry_run"])
            self.assertTrue(any("CONFIG_VALID_ONLY" in item["reason"] for item in summary["blocked"]))
            self.assertEqual(summary["run_timing"]["actual_ticks"], 0)
            self.assertFalse(any(summary["suite_coverage"]["runtime_samples"].values()))
            self.assertTrue((output / "samples.jsonl").exists() is False or output.joinpath("samples.jsonl").stat().st_size == 0)

    def test_stratified_evidence_sampler_and_mutation_scope(self):
        sys.path.insert(0, str(HARNESS.parent))
        import run_stability

        items = []
        for source in ("cloud", "edge"):
            for index in range(5):
                items.append(
                    {
                        "source": source,
                        "device_id": f"{source}-device",
                        "channel_id": f"{source}-channel",
                        "created_at": f"2026-11-14T0{index % 3}:30:00Z",
                        "image_url": f"/{source}/{index}.jpg",
                    }
                )
        selected = run_stability.select_stratified_evidence(items, per_group=1, limit=20)
        self.assertEqual(len(selected), 6)
        self.assertEqual(len({item["image_url"] for item in selected}), 6)

        baseline = json.loads(BASELINE.read_text(encoding="utf-8"))
        args = argparse.Namespace(
            baseline="smoke", label="unit", phase="continuous", duration=1.0,
            interval=1.0, request_timeout=1.0,
            suites={"cloud-restart"}, cloud_task_id="STABILITY_CLOUD",
            stability_channel="STABILITY_CHANNEL", allow_mutation=True,
            dry_run=True, expect_robot=False,
            output=Path(tempfile.gettempdir()) / "robot-platform-stability-unit",
        )
        harness = run_stability.Harness(args, baseline, {})
        self.assertTrue(harness.is_stability_task({"task_id": "STABILITY_CLOUD"}))
        self.assertFalse(harness.is_stability_task({"task_id": "CUSTOMER_TASK"}))
        harness.validate_controlled_scope()
        args.stability_channel = "CUSTOMER_CHANNEL"
        with self.assertRaises(run_stability.StabilityError):
            harness.validate_controlled_scope()

    def test_soak_gate_requires_both_17280_ticks_and_72h_wall_clock(self):
        sys.path.insert(0, str(HARNESS.parent))
        import run_stability

        baseline = json.loads(BASELINE.read_text(encoding="utf-8"))
        args = argparse.Namespace(
            baseline="soak72h", label="unit", phase="continuous", duration=259200.0,
            interval=15.0, request_timeout=1.0,
            suites={"cloud"}, cloud_task_id="", stability_channel="",
            allow_mutation=False, dry_run=False, expect_robot=False,
            output=Path(tempfile.gettempdir()) / "robot-platform-stability-soak-unit",
        )
        harness = run_stability.Harness(args, baseline, {})
        harness.observe("cloud_api", True, 10)
        harness.run_started_monotonic = time.monotonic() - 259201.0
        harness.tick_count = 17279
        gate = next(item for item in harness.evaluate() if item.name == "soak72h_duration_gate")
        self.assertFalse(gate.ok)
        self.assertEqual(gate.value["requiredTicks"], 17280)
        self.assertEqual(gate.value["requiredWallClockSeconds"], 259200)

    def test_manual_contains_required_acceptance_scenarios(self):
        manual = (ROOT / "docs" / "manuals" / "14-商业GA稳定性测试基线.md").read_text(encoding="utf-8")
        for term in ("72小时", "MQTT", "断流恢复", "OTA", "僵尸进程", "断电重启", "通过阈值", "阻塞项"):
            self.assertIn(term, manual)

    def test_matrix_is_complete_and_has_no_site_ip(self):
        text = MATRIX.read_text(encoding="utf-8-sig")
        rows = [line for line in text.splitlines() if line.strip()]
        self.assertGreaterEqual(len(rows), 19)
        self.assertNotIn("192.168.", text)
        required = {
            "ST-CLOUD-API",
            "ST-MQTT-RECONNECT",
            "ST-VIDEO-RECOVERY",
            "ST-CLOUD-ZOMBIE",
            "ST-AUTH-ON",
            "ST-CLOUD-DISPATCH",
            "ST-PROCESS-GROUP",
            "ST-RESULT-STREAM-CLOSE",
            "ST-RESULT-STREAM-FAULT",
            "ST-SCENARIO-PUBLISH",
            "ST-SCENARIO-ROLLBACK",
            "ST-SCENARIO-ARTIFACT",
            "ST-OTA-STATE",
            "ST-OTA-ROLLBACK",
            "ST-OTA-DELIVERY",
            "ST-DATA-RETENTION",
            "ST-ZLM-HOOK",
            "ST-ZLM-AUTH",
            "ST-CLOCK-SKEW",
            "ST-LOG-RESOURCE",
            "ST-MULTI-INSTANCE",
            "ST-FRONTEND",
            "ST-MIGRATION",
            "ST-PERFORMANCE",
            "ST-OTA-FAULT",
            "ST-ROBOT-HEALTH",
            "ST-POWER-RECOVERY",
        }
        self.assertTrue(required.issubset({line.split(",", 1)[0] for line in rows[1:]}))

    def test_acceptance_record_is_a_template_not_a_runtime_report(self):
        text = (HARNESS.parent / "ACCEPTANCE_RECORD.template.md").read_text(encoding="utf-8")
        self.assertIn("72小时 soak", text)
        self.assertIn("OTA 签名失败/回滚", text)
        self.assertIn("不得签署商业 GA", text)
        self.assertIn("<git commit>", text)
        self.assertIn("对象存储", text)


if __name__ == "__main__":
    unittest.main()
