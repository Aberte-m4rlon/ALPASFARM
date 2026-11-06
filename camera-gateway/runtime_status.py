from __future__ import annotations

import threading
import time
from datetime import datetime, timezone
from typing import Any


_LOCK = threading.Lock()
_LAST_FRAME_MONOTONIC: float | None = None
_LAST_DETECTION_MONOTONIC: float | None = None
_STATUS: dict[str, Any] = {
    "camera_state": "offline",
    "camera_discovery_state": "unknown",
    "camera_mac": None,
    "current_camera_ip": None,
    "camera_last_discovered_at": None,
    "detection_state": "starting",
    "counting_state": "initializing",
    "api_sync_state": "unknown",
    "last_frame_received_at": None,
    "detection_last_seen_at": None,
    "counting_last_update_at": None,
    "detected_animal_count": None,
    "inside_track_count": 0,
    "outside_track_count": 0,
    "new_entry_count": 0,
    "initial_occupancy_count": None,
}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def update_runtime_status(**changes: Any) -> None:
    global _LAST_FRAME_MONOTONIC, _LAST_DETECTION_MONOTONIC
    with _LOCK:
        _STATUS.update(changes)
        if changes.get("last_frame_received_at") is not None:
            _LAST_FRAME_MONOTONIC = time.monotonic()
        if changes.get("detection_last_seen_at") is not None:
            _LAST_DETECTION_MONOTONIC = time.monotonic()


def runtime_status_snapshot() -> dict[str, Any]:
    with _LOCK:
        return dict(_STATUS)


def runtime_is_fresh(stage: str, max_age_seconds: float) -> bool:
    with _LOCK:
        stamp = _LAST_FRAME_MONOTONIC if stage == "camera" else _LAST_DETECTION_MONOTONIC
    return stamp is not None and time.monotonic() - stamp <= max_age_seconds
