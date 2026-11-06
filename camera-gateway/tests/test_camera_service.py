import os
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from camera_discovery import CameraDiscoveryError
from camera_service import CameraService


class CameraServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self._state_path = str(Path(directory.name) / "camera-ip-state.json")
        self._discovery_state_patch = patch.dict(os.environ, {"CAMERA_DISCOVERY_STATE_PATH": self._state_path})
        self._discovery_state_patch.start()
        self.addCleanup(self._discovery_state_patch.stop)

    @staticmethod
    def discovery_for(ip_address: str):
        class Discovery:
            target_mac = "60156F204AF0"
            last_known_ip = "10.20.6.237"

            def discover(self) -> str:
                return ip_address

        return Discovery()

    def test_builds_credential_encoded_private_rtsp_url(self) -> None:
        with patch.dict(os.environ, {
            "CAMERA_RTSP_PORT": "554",
            "CAMERA_USERNAME": "camera user",
            "CAMERA_PASSWORD": "p@ss:word",
        }):
            service = CameraService(discovery=self.discovery_for("10.20.6.237"))
            service.discover_current_ip()
            self.assertEqual(
                service.stream_url("/stream1"),
                "rtsp://camera%20user:p%40ss%3Aword@10.20.6.237:554/stream1",
            )

    def test_rejects_public_camera_addresses_and_unsafe_paths(self) -> None:
        with patch.dict(os.environ, {
            "CAMERA_IP": "8.8.8.8",
            "CAMERA_USERNAME": "user",
            "CAMERA_PASSWORD": "password",
        }):
            service = CameraService()
            self.assertEqual(service.camera_ip, "")
            with self.assertRaisesRegex(ValueError, "verify the camera MAC"):
                service.stream_url("/stream1")

        with patch.dict(os.environ, {
            "CAMERA_USERNAME": "user",
            "CAMERA_PASSWORD": "password",
        }):
            service = CameraService(discovery=self.discovery_for("10.20.6.237"))
            service.discover_current_ip()
            with self.assertRaisesRegex(ValueError, "simple RTSP path"):
                service.stream_url("/stream1?user=bad")

    def test_reports_camera_reachability_and_recent_decoded_stream_separately(self) -> None:
        with patch.dict(os.environ, {
            "CAMERA_USERNAME": "user",
            "CAMERA_PASSWORD": "password",
        }):
            service = CameraService(discovery=self.discovery_for("10.20.6.237"))
            service.discover_current_ip()
            with patch("camera_service.probe_tcp", return_value=True):
                self.assertEqual(service.get_status(), {"camera_reachable": True, "stream_available": False})
                service._last_frame_at = time.monotonic()
                self.assertEqual(service.get_status(), {"camera_reachable": True, "stream_available": True})

    def test_stream_status_becomes_stale_without_a_new_decoded_frame(self) -> None:
        with patch.dict(os.environ, {
            "CAMERA_USERNAME": "user",
            "CAMERA_PASSWORD": "password",
        }), patch("camera_service.probe_tcp", return_value=True):
            service = CameraService(discovery=self.discovery_for("10.20.6.237"))
            service.discover_current_ip()
            service._last_frame_at = time.monotonic() - 100
            self.assertEqual(service.get_status(), {"camera_reachable": True, "stream_available": False})

    def test_connect_uses_the_discovered_ip_instead_of_the_last_known_lease(self) -> None:
        class Discovery:
            target_mac = "60156F204AF0"
            last_known_ip = "10.20.6.237"

            def discover(self) -> str:
                return "10.20.6.250"

        capture = type("Capture", (), {"set": lambda *_args: None})()
        with patch.dict(os.environ, {
            "CAMERA_USERNAME": "camera",
            "CAMERA_PASSWORD": "secret",
        }), patch("camera_service.cv2.VideoCapture", return_value=capture) as video_capture:
            service = CameraService(discovery=Discovery())
            service.connect("/stream1")

        self.assertIn("@10.20.6.250:554/stream1", video_capture.call_args.args[0])

    def test_connect_keeps_retryable_camera_offline_when_discovery_fails(self) -> None:
        class Discovery:
            target_mac = "60156F204AF0"
            last_known_ip = ""

            def discover(self) -> None:
                return None

        with patch.dict(os.environ, {
            "CAMERA_USERNAME": "camera",
            "CAMERA_PASSWORD": "secret",
        }), patch("camera_service.cv2.VideoCapture") as video_capture:
            service = CameraService(discovery=Discovery())
            with self.assertRaises(CameraDiscoveryError):
                service.connect("/stream1")

        video_capture.assert_not_called()


if __name__ == "__main__":
    unittest.main()
