from __future__ import annotations

import ipaddress
import os
import socket
import threading
import time
from pathlib import Path
from typing import Any, Callable
from urllib.parse import quote

import cv2
from camera_discovery import CameraDiscoveryError, CameraIpDiscovery, DEFAULT_CAMERA_MAC


def probe_tcp(host: str, port: int, timeout_seconds: float) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout_seconds):
            return True
    except OSError:
        return False


class CameraService:
    """Small RTSP camera adapter; inference receives decoded frames only."""

    def __init__(
        self,
        discovery: CameraIpDiscovery | None = None,
        discovery_status_callback: Callable[[str, str | None, str | None], None] | None = None,
    ) -> None:
        if hasattr(cv2, "setLogLevel") and hasattr(cv2, "LOG_LEVEL_SILENT"):
            cv2.setLogLevel(cv2.LOG_LEVEL_SILENT)
        self.port = self._port()
        self.username = os.getenv("CAMERA_USERNAME", "").strip()
        self.password = os.getenv("CAMERA_PASSWORD", "")
        self._capture: cv2.VideoCapture | None = None
        self._last_frame_at = 0.0
        self._lock = threading.Lock()
        state_path = Path(os.getenv(
            "CAMERA_DISCOVERY_STATE_PATH",
            str(Path(__file__).resolve().parent / "state" / "camera-ip-state.json"),
        ))
        self.discovery = discovery or CameraIpDiscovery(
            target_mac=os.getenv("CAMERA_MAC_ADDRESS", DEFAULT_CAMERA_MAC),
            port=self.port,
            last_known_ip=os.getenv("CAMERA_LAST_KNOWN_IP", os.getenv("CAMERA_IP", "")),
            state_path=state_path,
            configured_subnets=os.getenv("CAMERA_DISCOVERY_SUBNETS", ""),
            hostname=os.getenv("CAMERA_HOSTNAME", ""),
            max_hosts=self._bounded_setting("CAMERA_DISCOVERY_MAX_HOSTS", 8192, 16, 65_536),
            timeout_seconds=self._bounded_setting("CAMERA_DISCOVERY_TIMEOUT_SECONDS", 45, 1, 300),
            port_probe=probe_tcp,
            status_callback=discovery_status_callback,
        )
        self.camera_ip = ""
        if discovery_status_callback:
            discovery_status_callback("unknown", self.discovery.target_mac, None)

    @staticmethod
    def _bounded_setting(name: str, default: int, minimum: int, maximum: int) -> int:
        try:
            return max(minimum, min(maximum, int(os.getenv(name, str(default)))))
        except (TypeError, ValueError):
            return default

    def validate_config(self) -> None:
        if not self.username or not self.password:
            raise ValueError("Set CAMERA_USERNAME and CAMERA_PASSWORD in camera-gateway/.env.")
        # Constructing the discovery service validates the configured MAC.
        if not self.discovery.target_mac:
            raise ValueError("Set CAMERA_MAC_ADDRESS in camera-gateway/.env.")

    @staticmethod
    def validate_stream_path(stream_path: str) -> None:
        if not stream_path.startswith("/") or any(character in stream_path for character in "?#\r\n"):
            raise ValueError("CAMERA_STREAM_PATH must be a simple RTSP path such as /stream1.")

    def discover_current_ip(self) -> str | None:
        self.camera_ip = self.discovery.discover() or ""
        return self.camera_ip or None

    @staticmethod
    def _port() -> int:
        try:
            value = int(os.getenv("CAMERA_RTSP_PORT", "554"))
            if 1 <= value <= 65_535:
                return value
        except (TypeError, ValueError):
            pass
        return 554

    def stream_url(self, stream_path: str) -> str:
        if not self.username or not self.password:
            raise ValueError("Set camera credentials and CAMERA_MAC_ADDRESS in camera-gateway/.env.")
        if not self.camera_ip:
            raise ValueError("Discover and verify the camera MAC on the private LAN before building an RTSP URL.")
        try:
            address = ipaddress.ip_address(self.camera_ip)
        except ValueError as error:
            raise ValueError("CAMERA_IP must be a private local IP address.") from error
        if not address.is_private:
            raise ValueError("CAMERA_IP must be a private local IP address.")
        self.validate_stream_path(stream_path)
        host = f"[{self.camera_ip}]" if address.version == 6 else self.camera_ip
        return f"rtsp://{quote(self.username, safe='')}:{quote(self.password, safe='')}@{host}:{self.port}{stream_path}"

    def connect(self, stream_path: str) -> cv2.VideoCapture:
        self.disconnect()
        self.validate_config()
        if not self.discover_current_ip():
            raise CameraDiscoveryError("Target camera was not found on the connected private network.")
        url = self.stream_url(stream_path)
        parameters: list[int] = []
        if hasattr(cv2, "CAP_PROP_OPEN_TIMEOUT_MSEC"):
            parameters.extend([cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 8_000])
        if hasattr(cv2, "CAP_PROP_READ_TIMEOUT_MSEC"):
            parameters.extend([cv2.CAP_PROP_READ_TIMEOUT_MSEC, 8_000])
        capture = cv2.VideoCapture(url, cv2.CAP_FFMPEG, parameters) if parameters else cv2.VideoCapture(url, cv2.CAP_FFMPEG)
        try:
            capture.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        except Exception:
            pass
        with self._lock:
            self._capture = capture
        return capture

    def get_stream(self) -> tuple[bool, Any | None]:
        with self._lock:
            capture = self._capture
        if capture is None:
            return False, None
        received, frame = capture.read()
        if received and frame is not None:
            with self._lock:
                self._last_frame_at = time.monotonic()
        return bool(received), frame if received else None

    def is_online(self, timeout_seconds: float = 2.0) -> bool:
        return bool(self.camera_ip and probe_tcp(self.camera_ip, self.port, timeout_seconds))

    def get_status(self, stream_timeout_seconds: int = 90) -> dict[str, bool]:
        with self._lock:
            frame_is_recent = self._last_frame_at > 0 and time.monotonic() - self._last_frame_at <= stream_timeout_seconds
        reachable = self.is_online()
        return {
            "camera_reachable": reachable,
            "stream_available": reachable and frame_is_recent,
        }

    def disconnect(self) -> None:
        with self._lock:
            capture, self._capture = self._capture, None
        if capture is not None:
            capture.release()
