import sys
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "bridge"))

from robot_dog_video_bridge import (  # noqa: E402
    MjpegRtmpForwarder,
    boundary_from_content_type,
    extract_jpeg_frames,
    load_settings,
    parse_args,
)
from bridge_config import ConfigurationError  # noqa: E402


class RobotDogVideoBridgeTests(unittest.TestCase):
    def test_boundary_from_content_type(self):
        self.assertEqual(b"frame", boundary_from_content_type("multipart/x-mixed-replace; boundary=frame"))
        self.assertEqual(b"abc", boundary_from_content_type('multipart/x-mixed-replace; boundary="abc"'))

    def test_extract_complete_jpeg_frames_and_keep_partial(self):
        boundary = b"frame"
        jpeg_a = b"\xff\xd8A\xff\xd9"
        jpeg_b = b"\xff\xd8B\xff\xd9"
        partial = b"\xff\xd8C"
        payload = (
            b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + jpeg_a +
            b"\r\n--frame\r\nContent-Type: image/jpeg\r\n\r\n" + jpeg_b +
            b"\r\n--frame\r\nContent-Type: image/jpeg\r\n\r\n" + partial
        )
        frames, pending = extract_jpeg_frames(payload, boundary)
        self.assertEqual([jpeg_a, jpeg_b], frames)
        self.assertTrue(pending.endswith(partial))

    def test_ffmpeg_command_is_read_only_source_and_rtmp_target(self):
        forwarder = MjpegRtmpForwarder(
            "http://carrier-camera.local:8091/color",
            "rtmp://cloud-media.local:1935/stream/robot_dog_001_rgb",
            "ffmpeg",
            framerate=10,
        )
        command = forwarder.ffmpeg_command()
        self.assertIn("pipe:0", command)
        self.assertTrue(command[-1].startswith("rtmp://"))
        self.assertNotIn("/api/move", " ".join(command))

    def test_gstreamer_command_uses_fdsrc_and_rtmpsink(self):
        forwarder = MjpegRtmpForwarder(
            "http://carrier-camera.local:8091/color",
            "rtmp://cloud-media.local:1935/stream/robot_dog_001_rgb",
            "ffmpeg",
            framerate=8,
            backend="gstreamer",
            gst_launch_path="/usr/bin/gst-launch-1.0",
        )
        command = forwarder.gstreamer_command()
        self.assertEqual("/usr/bin/gst-launch-1.0", command[0])
        for element in ("fdsrc", "jpegparse", "jpegdec", "x264enc", "rtmpsink"):
            self.assertIn(element, command)
        self.assertIn("location=rtmp://cloud-media.local:1935/stream/robot_dog_001_rgb", command)
        self.assertIn("key-int-max=16", command)
        self.assertNotIn("/api/move", " ".join(command))

    def test_encoder_command_follows_backend(self):
        forwarder = MjpegRtmpForwarder(
            "http://source/color",
            "rtmp://target/stream",
            "ffmpeg",
            framerate=5,
            backend="gstreamer",
            gst_launch_path="gst-launch-1.0",
        )
        self.assertIn("rtmpsink", forwarder.encoder_command())

    def test_invalid_backend_is_rejected(self):
        with self.assertRaises(ValueError):
            MjpegRtmpForwarder(
                "http://source/color",
                "rtmp://target/stream",
                "ffmpeg",
                framerate=5,
                backend="nvenc",
            )

    def test_video_settings_have_no_builtin_site_address(self):
        with tempfile.TemporaryDirectory() as temporary:
            runtime = Path(temporary) / "runtime.env"
            runtime.write_text(
                "\n".join(
                    [
                        "ROBOT_MJPEG_URL=http://carrier-camera.local:8091/color",
                        "CLOUD_RTMP_URL=rtmp://cloud-media.local:1935/stream/robot_dog_001_rgb",
                    ]
                ),
                encoding="utf-8",
            )
            with patch.dict(os.environ, {}, clear=True):
                settings = load_settings(parse_args(["--config", str(runtime)]))
        self.assertEqual("http://carrier-camera.local:8091/color", settings["ROBOT_MJPEG_URL"])
        self.assertEqual("rtmp://cloud-media.local:1935/stream/robot_dog_001_rgb", settings["CLOUD_RTMP_URL"])

    def test_video_settings_fail_closed_when_required_configuration_is_missing(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaisesRegex(ConfigurationError, "ROBOT_MJPEG_URL"):
                load_settings(parse_args([]))

    def test_video_settings_reject_invalid_and_placeholder_addresses(self):
        # 999.168.0.1 是故意写出的非法地址（八位组越界），用例断言它被拒绝
        for setting, value in (
            ("ROBOT_MJPEG_URL", "http://999.168.0.1:8091/color"),
            ("CLOUD_RTMP_URL", "rtmp://<cloud-ip>:1935/stream/test"),
            ("ROBOT_MJPEG_URL", "rtsp://carrier-camera.local/color"),
        ):
            with tempfile.TemporaryDirectory() as temporary:
                runtime = Path(temporary) / "runtime.env"
                runtime.write_text(
                    "\n".join(
                        [
                            "ROBOT_MJPEG_URL=http://carrier-camera.local:8091/color",
                            "CLOUD_RTMP_URL=rtmp://cloud-media.local:1935/stream/robot_dog_001_rgb",
                            f"{setting}={value}",
                        ]
                    ),
                    encoding="utf-8",
                )
                with patch.dict(os.environ, {}, clear=True):
                    with self.assertRaisesRegex(ConfigurationError, setting):
                        load_settings(parse_args(["--config", str(runtime)]))


if __name__ == "__main__":
    unittest.main()
