#!/usr/bin/env python3
"""Forward a robot_dog MJPEG stream to cloud ZLM through ffmpeg RTMP."""

from __future__ import annotations

import argparse
import json
import os
import shutil
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.request
from collections.abc import Mapping
from pathlib import Path
from typing import BinaryIO

try:
    from .bridge_config import ConfigurationError, require_settings, validate_endpoint_url
except ImportError:  # Direct execution: python bridge/robot_dog_video_bridge.py
    from bridge_config import ConfigurationError, require_settings, validate_endpoint_url


USER_AGENT = "robot-platform-video-bridge/0.3"


def parse_env_file(path: str) -> dict[str, str]:
    values: dict[str, str] = {}
    with open(path, encoding="utf-8") as handle:
        for raw_line in handle:
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip()
    return values


def boundary_from_content_type(content_type: str) -> bytes:
    for part in content_type.split(";"):
        item = part.strip()
        if item.lower().startswith("boundary="):
            boundary = item.split("=", 1)[1].strip().strip('"')
            if boundary:
                return boundary.encode("ascii", errors="strict")
    raise ValueError(f"MJPEG content type has no boundary: {content_type}")


def extract_jpeg_frames(buffer: bytes, boundary: bytes) -> tuple[list[bytes], bytes]:
    """Extract complete JPEG frames from an MJPEG multipart buffer."""
    frames: list[bytes] = []
    marker = b"--" + boundary
    chunks = buffer.split(marker)
    # The tail after the last boundary is incomplete; retain it.
    for chunk in chunks[:-1]:
        start = chunk.find(b"\xff\xd8")
        end = chunk.rfind(b"\xff\xd9")
        if start >= 0 and end >= start + 1:
            frames.append(chunk[start : end + 2])
    return frames, chunks[-1] if chunks else b""


class MjpegRtmpForwarder:
    def __init__(
        self,
        source_url: str,
        target_url: str,
        ffmpeg_path: str,
        *,
        framerate: float,
        width: int | None = None,
        height: int | None = None,
        backend: str = "ffmpeg",
        gst_launch_path: str | None = None,
    ) -> None:
        self.source_url = source_url
        self.target_url = target_url
        self.ffmpeg_path = ffmpeg_path
        self.framerate = framerate
        self.width = width
        self.height = height
        if backend not in {"ffmpeg", "gstreamer"}:
            raise ValueError(f"unsupported video bridge backend: {backend}")
        self.backend = backend
        self.gst_launch_path = gst_launch_path or "gst-launch-1.0"

    def encoder_command(self) -> list[str]:
        if self.backend == "gstreamer":
            return self.gstreamer_command()
        return self.ffmpeg_command()

    def ffmpeg_command(self) -> list[str]:
        scale = (
            f"scale={self.width}:{self.height}"
            if self.width is not None and self.height is not None
            else None
        )
        filters = ["deblock=filter=weak:block=4:alpha=0.25"]
        if scale:
            filters.append(scale)
        command = [
            self.ffmpeg_path,
            "-hide_banner",
            "-loglevel",
            "warning",
            "-nostdin",
            "-f",
            "mjpeg",
            "-framerate",
            str(self.framerate),
            "-use_wallclock_as_timestamps",
            "1",
            "-i",
            "pipe:0",
            "-vf",
            ",".join(filters),
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-tune",
            "zerolatency",
            "-pix_fmt",
            "yuv420p",
            "-g",
            str(max(1, round(self.framerate * 2))),
            "-bf",
            "0",
            "-an",
            "-f",
            "flv",
            self.target_url,
        ]
        return command

    def gstreamer_command(self) -> list[str]:
        """Build the Jetson GStreamer pipeline used when ffmpeg lacks RTMP support."""
        raw_caps = "video/x-raw,format=I420"
        if self.width is not None and self.height is not None:
            raw_caps += f",width={self.width},height={self.height}"
        key_int = max(1, round(self.framerate * 2))
        return [
            self.gst_launch_path,
            "-q",
            "fdsrc",
            "blocksize=65536",
            "!",
            "jpegparse",
            "!",
            "jpegdec",
            "!",
            "videoconvert",
            "!",
            raw_caps,
            "!",
            "x264enc",
            "tune=zerolatency",
            "speed-preset=veryfast",
            "bitrate=1000",
            f"key-int-max={key_int}",
            "bframes=0",
            "!",
            "h264parse",
            "!",
            "flvmux",
            "streamable=true",
            "!",
            "rtmpsink",
            f"location={self.target_url}",
        ]

    def run(self, duration: float | None = None) -> dict[str, object]:
        started = time.monotonic()
        frame_count = 0
        byte_count = 0
        reconnect_count = 0
        return_code: int | None = 0
        last_error = ""
        stop = False

        def request_stop(_signum: int, _frame: object) -> None:
            nonlocal stop
            stop = True

        signal.signal(signal.SIGINT, request_stop)
        signal.signal(signal.SIGTERM, request_stop)

        while not stop:
            elapsed = time.monotonic() - started
            remaining = duration - elapsed if duration is not None else None
            if remaining is not None and remaining <= 0:
                break
            segment = self._run_segment(remaining, stop)
            frame_count += int(segment["frames"])
            byte_count += int(segment["source_bytes"])
            return_code = int(segment["ffmpeg_returncode"])
            last_error = str(segment["error"] or "")
            elapsed = time.monotonic() - started
            if duration is not None and elapsed >= duration:
                break
            reconnect_count += 1
            time.sleep(min(1.0, remaining if remaining is not None else 1.0))

        return {
            "source_url": self.source_url,
            "target_url": self.target_url,
            "elapsed_seconds": round(time.monotonic() - started, 3),
            "frames": frame_count,
            "source_bytes": byte_count,
            "reconnects": reconnect_count,
            "ffmpeg_returncode": return_code,
            "error": last_error,
        }

    def _run_segment(self, duration: float | None, stop: bool) -> dict[str, object]:
        request = urllib.request.Request(
            self.source_url,
            headers={"User-Agent": USER_AGENT, "Accept": "multipart/x-mixed-replace"},
        )
        started = time.monotonic()
        frame_count = 0
        byte_count = 0
        last_error = ""
        process = subprocess.Popen(
            self.encoder_command(),
            stdin=subprocess.PIPE,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
        assert process.stdin is not None
        ffmpeg_stdin: BinaryIO = process.stdin

        try:
            with urllib.request.urlopen(request, timeout=15) as response:
                content_type = response.headers.get("Content-Type", "")
                boundary = boundary_from_content_type(content_type)
                pending = b""
                while not stop:
                    chunk = response.read(64 * 1024)
                    if not chunk:
                        break
                    byte_count += len(chunk)
                    frames, pending = extract_jpeg_frames(pending + chunk, boundary)
                    for frame in frames:
                        try:
                            ffmpeg_stdin.write(frame)
                            frame_count += 1
                        except BrokenPipeError:
                            break
                    if duration is not None and time.monotonic() - started >= duration:
                        break
            ffmpeg_stdin.close()
            return_code = process.wait(timeout=15)
            stderr = process.stderr.read() if process.stderr else b""
            if process.stderr:
                process.stderr.close()
            last_error = stderr.decode("utf-8", errors="replace").strip()
        except urllib.error.URLError as error:
            last_error = str(error)
            return_code = -1
        except Exception as error:
            last_error = str(error)
            return_code = -1
            try:
                ffmpeg_stdin.close()
                process.terminate()
                process.wait(timeout=5)
            except Exception:
                pass
        finally:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()

        return {
            "source_url": self.source_url,
            "target_url": self.target_url,
            "elapsed_seconds": round(time.monotonic() - started, 3),
            "frames": frame_count,
            "source_bytes": byte_count,
            "ffmpeg_returncode": return_code,
            "error": last_error,
        }


def load_settings(args: argparse.Namespace) -> dict[str, str]:
    settings = {
        "FFMPEG_PATH": shutil.which("ffmpeg") or "ffmpeg",
        "VIDEO_BRIDGE_BACKEND": "ffmpeg",
        "GST_LAUNCH_PATH": shutil.which("gst-launch-1.0") or "gst-launch-1.0",
    }
    if args.config:
        settings.update(parse_env_file(args.config))
    settings.update(
        {
            key: value
            for key, value in os.environ.items()
            if key
            in {
                "ROBOT_MJPEG_URL",
                "CLOUD_RTMP_URL",
                "FFMPEG_PATH",
                "VIDEO_BRIDGE_BACKEND",
                "GST_LAUNCH_PATH",
            }
        }
    )
    require_settings(settings, ("ROBOT_MJPEG_URL", "CLOUD_RTMP_URL"))
    settings["ROBOT_MJPEG_URL"] = validate_endpoint_url(
        "ROBOT_MJPEG_URL", settings["ROBOT_MJPEG_URL"], allowed_schemes={"http", "https"}
    )
    settings["CLOUD_RTMP_URL"] = validate_endpoint_url(
        "CLOUD_RTMP_URL", settings["CLOUD_RTMP_URL"], allowed_schemes={"rtmp", "rtmps"}
    )
    if settings["VIDEO_BRIDGE_BACKEND"] not in {"ffmpeg", "gstreamer"}:
        raise ValueError(
            "Invalid VIDEO_BRIDGE_BACKEND: expected ffmpeg or gstreamer, "
            f"got {settings['VIDEO_BRIDGE_BACKEND']!r}"
        )
    return settings


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", help="robot-dog runtime.env path")
    parser.add_argument("--duration", type=float, help="stop after N seconds (test mode)")
    parser.add_argument("--framerate", type=float, default=10.0)
    parser.add_argument(
        "--backend",
        choices=("ffmpeg", "gstreamer"),
        help="encoder backend (Jetson images without ffmpeg RTMP support use gstreamer)",
    )
    parser.add_argument("--width", type=int)
    parser.add_argument("--height", type=int)
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if args.framerate <= 0:
        raise ValueError("--framerate must be greater than zero")
    try:
        settings = load_settings(args)
    except ConfigurationError as error:
        print(f"configuration error: {error}", file=sys.stderr)
        return 2
    forwarder = MjpegRtmpForwarder(
        settings["ROBOT_MJPEG_URL"],
        settings["CLOUD_RTMP_URL"],
        settings["FFMPEG_PATH"],
        framerate=args.framerate,
        width=args.width,
        height=args.height,
        backend=args.backend or settings["VIDEO_BRIDGE_BACKEND"],
        gst_launch_path=settings["GST_LAUNCH_PATH"],
    )
    result = forwarder.run(args.duration)
    print(json.dumps(result, ensure_ascii=False, separators=(",", ":")), flush=True)
    return 0 if result["frames"] and result["ffmpeg_returncode"] in (0, None) else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
