import queue
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import gateway
from runtime_status import runtime_status_snapshot, update_runtime_status


class GatewayRuntimeTests(unittest.TestCase):
    def test_inference_worker_retries_counter_initialization_instead_of_exiting(self) -> None:
        detector = object()
        constructor = MagicMock(side_effect=[RuntimeError("weights temporarily unavailable"), detector])
        session = MagicMock()
        session_context = MagicMock()
        session_context.__enter__.return_value = session
        frames = queue.Queue()
        frames.put(None)

        with patch.dict("sys.modules", {"inference": SimpleNamespace(LocalCameraCounter=constructor)}), \
             patch.object(gateway.stop_event, "wait", return_value=False) as wait, \
             patch.object(gateway.requests, "Session", return_value=session_context):
            gateway.stopping = False
            gateway.run_inference_worker(frames, "https://example.test/detections", "https://example.test/settings", "x" * 40)

        self.assertEqual(constructor.call_count, 2)
        wait.assert_called_once()
        self.assertEqual(runtime_status_snapshot()["detection_state"], "running")

    def test_runtime_status_updates_keep_camera_detection_and_counting_separate(self) -> None:
        update_runtime_status(camera_state="connected", detection_state="error", counting_state="error")
        status = runtime_status_snapshot()
        self.assertEqual(status["camera_state"], "connected")
        self.assertEqual(status["detection_state"], "error")
        self.assertEqual(status["counting_state"], "error")


if __name__ == "__main__":
    unittest.main()
