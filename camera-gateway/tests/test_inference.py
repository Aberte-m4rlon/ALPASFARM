import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import inference
from event_tracker import GateCrossingTracker


class CameraInferenceTests(unittest.TestCase):
    def test_counter_disables_identification_and_preserves_full_frame_animals_on_both_sides(self) -> None:
        counter = inference.LocalCameraCounter.__new__(inference.LocalCameraCounter)
        counter.line_y = 0.55
        counter.entry_flow = "top-to-bottom"
        counter.settings_ready = True
        counter.config_revision = 4
        counter.counting_session_id = None
        counter.initial_occupancy_complete = True
        counter.initial_scan_started_at = None
        counter.initial_scan_frames = 0
        counter.pending_initial_occupancy = None
        counter.initial_scan_seconds = 3.0
        counter.initial_scan_min_frames = 3
        counter.initial_scan_min_hits = 3
        counter.crossing_tracker = MagicMock()
        counter.crossing_tracker.observe.return_value = []
        counter.outbox = MagicMock()
        counter.outbox.pending.return_value = []
        outside_goat = {
            "class": "goat",
            "confidence": 0.9,
            "bbox": {"x1": 1, "y1": 5, "x2": 20, "y2": 30},
            "tracking_id": "17",
            "eartag_numbers": [{"value": "25", "confidence": 99}],
        }
        inside_sheep = {
            "class": "sheep",
            "confidence": 0.88,
            "bbox": {"x1": 70, "y1": 65, "x2": 98, "y2": 95},
            "tracking_id": "18",
        }
        detection_result = {
            "predictions": [outside_goat, inside_sheep],
            "counts": {"total": 2},
            "inference_ms": 12.0,
            "image": {"width": 100, "height": 100},
        }

        encoded_image = MagicMock()
        encoded_image.tobytes.return_value = b"jpeg"
        decoded_image = SimpleNamespace(width=100, height=100)
        with patch.object(inference.cv2, "imencode", return_value=(True, encoded_image)), \
             patch.object(inference, "decode_image", return_value=decoded_image), \
             patch.object(inference, "detect", return_value=detection_result) as detect:
            result = counter.process(object())

        self.assertIs(detect.call_args.args[0], decoded_image)
        self.assertFalse(detect.call_args.kwargs["include_identification"])
        self.assertNotIn("identification_max_detections", detect.call_args.kwargs)
        self.assertEqual(
            result["predictions"],
            [
                {"class": "goat", "confidence": 0.9, "bbox": outside_goat["bbox"], "tracking_id": "17"},
                {"class": "sheep", "confidence": 0.88, "bbox": inside_sheep["bbox"], "tracking_id": "18"},
            ],
        )
        counter.crossing_tracker.observe.assert_called_once_with(
            [outside_goat, inside_sheep], 100, allow_crossings=True, freeze_sides=False,
        )
        self.assertEqual(result["crossings"], [])

    def test_initial_occupancy_scan_counts_stable_inside_track_once(self) -> None:
        counter = inference.LocalCameraCounter.__new__(inference.LocalCameraCounter)
        counter.line_y = 0.5
        counter.entry_flow = "top-to-bottom"
        counter.settings_ready = True
        counter.config_revision = 4
        counter.counting_session_id = "e0bd48b0-d91b-4dc9-895d-1c7aa8787cc4"
        counter.initial_occupancy_complete = False
        counter.initial_scan_started_at = inference.time.monotonic() - 10
        counter.initial_scan_frames = 0
        counter.pending_initial_occupancy = None
        counter.initial_scan_seconds = 3.0
        counter.initial_scan_min_frames = 3
        counter.initial_scan_min_hits = 3
        counter.crossing_tracker = GateCrossingTracker(line_y=0.5)
        counter.outbox = MagicMock()
        counter.outbox.pending.return_value = []
        sheep = {
            "class": "sheep", "confidence": 0.87,
            "bbox": {"x1": 10, "y1": 60, "x2": 30, "y2": 80}, "tracking_id": "17",
        }
        detection_result = {
            "predictions": [sheep], "counts": {"total": 1},
            "inference_ms": 10.0, "image": {"width": 100, "height": 100},
        }
        encoded_image = MagicMock()
        encoded_image.tobytes.return_value = b"jpeg"
        decoded_image = SimpleNamespace(width=100, height=100)

        with patch.object(inference.cv2, "imencode", return_value=(True, encoded_image)), \
             patch.object(inference, "decode_image", return_value=decoded_image), \
             patch.object(inference, "detect", return_value=detection_result):
            results = [counter.process(object()) for _ in range(3)]

        scan = results[-1]["initial_occupancy_scan"]
        self.assertEqual(scan["session_id"], counter.counting_session_id)
        self.assertEqual(len(scan["animals"]), 1)
        self.assertEqual(scan["animals"][0]["animal_type"], "sheep")
        self.assertEqual(scan["animals"][0]["tracking_id"], "T-017")
        self.assertEqual(results[-1]["crossings"], [])
        self.assertFalse(counter.initial_occupancy_complete)

        counter.acknowledge_initial_occupancy(counter.counting_session_id)
        with patch.object(inference.cv2, "imencode", return_value=(True, encoded_image)), \
             patch.object(inference, "decode_image", return_value=decoded_image), \
             patch.object(inference, "detect", return_value=detection_result):
            following = counter.process(object())
        self.assertNotIn("initial_occupancy_scan", following)
        self.assertEqual(following["crossings"], [])
        self.assertTrue(counter.initial_occupancy_complete)


if __name__ == "__main__":
    unittest.main()
