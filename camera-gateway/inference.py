from __future__ import annotations

import os
import sys
import logging
import time
import uuid
from pathlib import Path
from typing import Any

import cv2


ROOT = Path(__file__).resolve().parent
ML_SERVER_ROOT = (ROOT / ".." / "ml-server").resolve()
DEFAULT_MODEL_PATH = ML_SERVER_ROOT / "models" / "active" / "best.pt"
MODEL_PATH = Path(os.getenv("CAMERA_MODEL_PATH", str(DEFAULT_MODEL_PATH))).expanduser()
if not MODEL_PATH.is_absolute():
    MODEL_PATH = (ROOT / MODEL_PATH).resolve()

os.environ.setdefault("YOLO_SPECIES_MODEL_PATH", str(MODEL_PATH))
os.environ.setdefault("YOLO_MODEL_VERSION", "camera-animal-counter")
sys.path.insert(0, str(ML_SERVER_ROOT))

from app.species_detector import decode_image, detect  # noqa: E402
from crossing_outbox import CrossingOutbox  # noqa: E402
from event_tracker import GateCrossingTracker  # noqa: E402

logger = logging.getLogger("alpasfarm.camera_gateway")

OUTBOX_PATH = Path(os.getenv("CAMERA_CROSSING_OUTBOX_PATH", str(ROOT / "state" / "camera-crossings-outbox.json"))).expanduser()
if not OUTBOX_PATH.is_absolute():
    OUTBOX_PATH = (ROOT / OUTBOX_PATH).resolve()


def _bounded_float_env(name: str, default: float, minimum: float, maximum: float) -> float:
    try:
        value = float(os.getenv(name, str(default)))
        if value != value or value in (float("inf"), float("-inf")):
            return default
        return max(minimum, min(maximum, value))
    except (TypeError, ValueError):
        return default


def _bounded_int_env(name: str, default: int, minimum: int, maximum: int) -> int:
    try:
        return max(minimum, min(maximum, int(os.getenv(name, str(default)))))
    except (TypeError, ValueError):
        return default


class LocalCameraCounter:
    """Detect livestock and queue track-based crossings until the database confirms them."""

    def __init__(self) -> None:
        if not MODEL_PATH.is_file():
            raise FileNotFoundError(f"Configured camera counter weights do not exist: {MODEL_PATH}")
        from app.species_detector import load_species_model

        load_species_model()
        # The persisted backend settings are the only active counting config.
        # Detection may start immediately, but crossings stay disabled until
        # the gateway has fetched the saved line from the backend.
        self.line_y = 0.5
        self.entry_flow = "top-to-bottom"
        self.settings_ready = False
        self.config_revision = 0
        self.counting_session_id: str | None = None
        self.initial_occupancy_complete = True
        self.initial_scan_started_at: float | None = None
        self.initial_scan_frames = 0
        self.pending_initial_occupancy: dict[str, Any] | None = None
        self.initial_scan_seconds = _bounded_float_env("CAMERA_INITIAL_OCCUPANCY_SECONDS", 3.0, 1.0, 15.0)
        self.initial_scan_min_frames = _bounded_int_env("CAMERA_INITIAL_OCCUPANCY_MIN_FRAMES", 3, 3, 60)
        self.initial_scan_min_hits = _bounded_int_env("CAMERA_INITIAL_OCCUPANCY_MIN_TRACK_HITS", 3, 3, 30)
        self.crossing_tracker = GateCrossingTracker(
            line_y=self.line_y,
            entry_flow=self.entry_flow,
        )
        self.outbox = CrossingOutbox(OUTBOX_PATH)

    def set_gate_settings(
        self,
        line_y: float,
        entry_flow: str,
        revision: int = 0,
        session_id: str | None = None,
        initial_occupancy_complete: bool = False,
    ) -> None:
        if isinstance(line_y, bool) or not isinstance(line_y, (int, float)):
            raise ValueError("The saved camera gate line is invalid.")
        if not isinstance(entry_flow, str):
            raise ValueError("The saved camera entry direction is invalid.")
        if entry_flow != "top-to-bottom":
            raise ValueError("Camera entry direction is fixed to top-to-bottom.")
        if not 0.25 <= float(line_y) <= 0.75:
            raise ValueError("The saved camera gate line is outside the supported range.")
        if isinstance(revision, bool) or not isinstance(revision, int) or revision < 0:
            raise ValueError("The saved camera settings revision is invalid.")
        if session_id is not None and (not isinstance(session_id, str) or not session_id):
            raise ValueError("The active camera counting session is invalid.")
        updated_line = float(line_y)
        session_changed = session_id != self.counting_session_id
        line_changed = (updated_line, entry_flow) != (self.line_y, self.entry_flow)
        if session_changed or line_changed:
            # Relearn each track's side after a setting change so moving the
            # line cannot itself invent a crossing.
            self.crossing_tracker = GateCrossingTracker(line_y=updated_line, entry_flow=entry_flow)
            self.line_y = updated_line
            self.entry_flow = entry_flow
            self.counting_session_id = session_id
            self.pending_initial_occupancy = None
            self.initial_scan_started_at = time.monotonic()
            self.initial_scan_frames = 0
        if session_id is None:
            self.initial_occupancy_complete = True
            self.pending_initial_occupancy = None
        elif session_changed or line_changed:
            self.initial_occupancy_complete = bool(initial_occupancy_complete)
        elif initial_occupancy_complete:
            self.initial_occupancy_complete = True
            self.pending_initial_occupancy = None
        self.config_revision = revision
        self.settings_ready = True

    def acknowledge_crossings(self, event_keys: list[str]) -> None:
        self.outbox.acknowledge(event_keys)

    def acknowledge_initial_occupancy(self, session_id: str | None) -> None:
        if session_id and session_id == self.counting_session_id:
            self.initial_occupancy_complete = True
            self.pending_initial_occupancy = None

    def _make_initial_occupancy_snapshot(self, now: float) -> dict[str, Any] | None:
        if (self.initial_occupancy_complete or self.pending_initial_occupancy is not None
                or self.counting_session_id is None or self.initial_scan_started_at is None):
            return self.pending_initial_occupancy
        if self.initial_scan_frames < self.initial_scan_min_frames:
            return None
        if now - self.initial_scan_started_at < self.initial_scan_seconds:
            return None
        tracks = self.crossing_tracker.stable_inside_tracks(
            now,
            inside_side="bottom" if self.entry_flow == "top-to-bottom" else "top",
            min_hits=self.initial_scan_min_hits,
        )
        seen_ids: set[str] = set()
        animals = []
        for track in tracks:
            tracking_id = track.get("tracking_id")
            animal_type = track.get("animal_type")
            if not isinstance(tracking_id, str) or tracking_id in seen_ids or animal_type not in {"goat", "sheep"}:
                continue
            try:
                numeric_id = int(tracking_id)
                confidence = max(0.0, min(1.0, float(track.get("confidence", 0.0))))
            except (TypeError, ValueError):
                continue
            seen_ids.add(tracking_id)
            animals.append({
                "event_key": str(uuid.uuid4()),
                "tracking_id": f"T-{numeric_id:03d}",
                "animal_type": animal_type,
                "confidence": round(confidence, 4),
                "config_revision": self.config_revision,
            })
        self.pending_initial_occupancy = {
            "session_id": self.counting_session_id,
            "animals": animals,
        }
        logger.info(
            "Initial occupancy scan stabilized: session=%s inside_tracks=%s; waiting for database acknowledgement.",
            self.counting_session_id,
            len(animals),
        )
        return self.pending_initial_occupancy

    def process(self, frame: Any) -> dict[str, Any]:
        encoded, jpeg = cv2.imencode(".jpg", frame)
        if not encoded:
            raise ValueError("Camera frame could not be encoded for counting.")
        image = decode_image(jpeg.tobytes(), "image/jpeg")
        # Give YOLO the complete decoded frame. The counting line is used only
        # after inference, when the tracker evaluates a movement crossing.
        debug_enabled = os.getenv("CAMERA_GATEWAY_DEBUG", "").strip().lower() in {"1", "true", "yes", "on"}
        result = detect(
            image,
            persist_tracking=True,
            device="cpu",
            include_identification=False,
            include_diagnostics=debug_enabled,
        )
        predictions = [
            prediction for prediction in result["predictions"][:50]
            if prediction.get("class") in {"goat", "sheep"}
        ]
        scan_active = self.settings_ready and self.counting_session_id is not None and not self.initial_occupancy_complete
        new_events = self.crossing_tracker.observe(
            predictions,
            image.height,
            allow_crossings=not scan_active,
            freeze_sides=scan_active and self.pending_initial_occupancy is not None,
        ) if self.settings_ready else []
        if scan_active:
            self.initial_scan_frames += 1
        initial_occupancy = self._make_initial_occupancy_snapshot(time.monotonic()) if scan_active else None
        if debug_enabled:
            inside_side = "bottom" if self.entry_flow == "top-to-bottom" else "top"
            outside_count = 0
            inside_count = 0
            near_line_count = 0
            tracked = []
            for prediction in predictions:
                box = prediction.get("bbox", {})
                try:
                    center_y = (float(box["y1"]) + float(box["y2"])) / (2 * image.height)
                except (KeyError, TypeError, ValueError, ZeroDivisionError):
                    continue
                side = "top" if center_y < self.line_y - 0.035 else (
                    "bottom" if center_y > self.line_y + 0.035 else "line"
                )
                if side == "line":
                    near_line_count += 1
                elif side == inside_side:
                    inside_count += 1
                else:
                    outside_count += 1
                tracking_id = prediction.get("tracking_id")
                if isinstance(tracking_id, str):
                    tracked.append(f"{tracking_id}:{prediction['class']}:{side.upper()}")
            log.info(
                "Detection pipeline: frame_received=true yolo=success detections_raw=%s detections_after_filter=%s goat=%s sheep=%s tracks=%s outside=%s inside=%s near_line=%s initial_occupancy=%s new_crossings=%s api_sync=pending.",
                result.get("diagnostics", {}).get("detections_raw", len(predictions)),
                result.get("diagnostics", {}).get("detections_after_filter", len(predictions)),
                sum(prediction.get("class") == "goat" for prediction in predictions),
                sum(prediction.get("class") == "sheep" for prediction in predictions),
                ",".join(tracked) or "none",
                outside_count,
                inside_count,
                near_line_count,
                len(initial_occupancy.get("animals", [])) if initial_occupancy else 0,
                len(new_events),
            )
        queued_events: list[dict[str, Any]] = []
        for event in new_events:
            tracker_id = event.get("tracking_id")
            if not isinstance(tracker_id, str) or not tracker_id.isascii() or not tracker_id.isdigit():
                continue
            queued_events.append({
                "session_id": self.counting_session_id,
                "event_key": event["event_id"],
                "tracking_id": f"T-{int(tracker_id):03d}",
                "animal_type": event["animal_type"],
                "direction": "entry" if event["direction"] == "IN" else "exit",
                "confidence": event["confidence"],
                "config_revision": self.config_revision,
            })
        self.outbox.enqueue(queued_events)
        inside_side = "bottom" if self.entry_flow == "top-to-bottom" else "top"
        track_counts = self.crossing_tracker.track_state_counts(inside_side=inside_side)
        initial_animals = initial_occupancy.get("animals", []) if initial_occupancy else []
        return {
            "success": True,
            "animal_count": int(result["counts"]["total"]),
            "entries_total": 0,
            "exits_total": 0,
            "goat_entries_total": 0,
            "goat_exits_total": 0,
            "sheep_entries_total": 0,
            "sheep_exits_total": 0,
            "model_version": "camera-animal-counter",
            "inference_ms": result["inference_ms"],
            "image": result["image"],
            "config_revision": self.config_revision,
            "crossings": self.outbox.pending(100),
            **({"initial_occupancy_scan": initial_occupancy} if initial_occupancy is not None else {}),
            "gateway_runtime": {
                "detected_animal_count": len(predictions),
                "tracks": track_counts["tracks"],
                "inside_tracks": track_counts["inside"],
                "outside_tracks": track_counts["outside"],
                "new_entries": sum(event.get("direction") == "IN" for event in new_events),
                "initial_occupancy_count": len(initial_animals) if initial_occupancy is not None else None,
            },
            "predictions": [
                {
                    "class": prediction["class"],
                    "confidence": prediction["confidence"],
                    "bbox": prediction["bbox"],
                    **({"tracking_id": prediction["tracking_id"]} if prediction.get("tracking_id") is not None else {}),
                }
                for prediction in predictions
            ],
        }
