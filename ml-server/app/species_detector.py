import hmac
import logging
import os
import threading
from io import BytesIO
from pathlib import Path
from typing import Any

try:
    from dotenv import load_dotenv
except ImportError:
    load_dotenv = None

if load_dotenv:
    load_dotenv()

from PIL import Image, ImageOps, UnidentifiedImageError

# Keep Pillow's strict opener before Ultralytics adds its optional HEIF fallback.
_PIL_IMAGE_OPEN = Image.open

logger = logging.getLogger("ml-server.species")

MAX_IMAGE_BYTES = int(os.getenv("MAX_IMAGE_BYTES", str(10 * 1024 * 1024)))
MAX_IMAGE_PIXELS = int(os.getenv("MAX_IMAGE_PIXELS", "20000000"))
CONFIDENCE_THRESHOLD = float(os.getenv("YOLO_CONFIDENCE_THRESHOLD", "0.25"))
DEFAULT_MODEL_PATH = Path(__file__).resolve().parents[1] / "models" / "best.pt"
MODEL_PATH = Path(os.getenv("YOLO_SPECIES_MODEL_PATH", str(DEFAULT_MODEL_PATH)))
ALLOWED_IMAGE_TYPES = {
    "image/jpeg": {"JPEG"},
    "image/png": {"PNG"},
    "image/webp": {"WEBP"},
}

_model: Any = None
_model_error: str | None = None
_model_lock = threading.RLock()


class SpeciesModelUnavailable(RuntimeError):
    pass


class InvalidImage(ValueError):
    pass


def model_status() -> dict[str, Any]:
    return {
        "model_loaded": _model is not None,
        "weights_present": MODEL_PATH.is_file(),
        "model_path_configured": bool(os.getenv("YOLO_SPECIES_MODEL_PATH")) or str(MODEL_PATH) == str(DEFAULT_MODEL_PATH),
        "model_error": _model_error,
        "classes": ["goat", "sheep"] if _model is not None else [],
        "version": os.getenv("YOLO_MODEL_VERSION", "goat-sheep-yolo"),
    }


def _load_model():
    global _model, _model_error
    with _model_lock:
        if _model is not None:
            return _model
        if not MODEL_PATH.is_file():
            _model_error = "Weights file is missing."
            raise SpeciesModelUnavailable(_model_error)
        try:
            from ultralytics import YOLO

            candidate = YOLO(str(MODEL_PATH))
            names = candidate.names
            values = names.values() if isinstance(names, dict) else names
            normalized = {str(name).strip().lower() for name in values}
            if normalized != {"goat", "sheep"}:
                _model_error = "Configured weights must contain exactly goat and sheep classes."
                raise SpeciesModelUnavailable(_model_error)
            _model = candidate
            _model_error = None
            logger.info("Goat/sheep YOLO model loaded from configured private storage.")
            return _model
        except SpeciesModelUnavailable:
            raise
        except Exception as error:
            _model_error = "Configured YOLO weights could not be loaded."
            logger.exception("Could not load configured goat/sheep model: %s", error)
            raise SpeciesModelUnavailable(_model_error) from error


def load_species_model() -> Any:
    """Load only the configured goat/sheep detector; never substitute weights."""
    return _load_model()


def verify_species_api_key(candidate: str | None) -> None:
    expected = os.getenv("SPECIES_API_KEY", "")
    if not expected:
        raise SpeciesModelUnavailable("Species API secret is not configured.")
    if not candidate or not hmac.compare_digest(candidate, expected):
        raise PermissionError("Invalid API key.")


def decode_image(contents: bytes, content_type: str | None) -> Image.Image:
    accepted_formats = ALLOWED_IMAGE_TYPES.get((content_type or "").lower())
    if accepted_formats is None:
        raise InvalidImage("Upload must be JPG, PNG, or WebP.")
    if not contents or len(contents) > MAX_IMAGE_BYTES:
        raise InvalidImage("Image is empty or exceeds the upload limit.")

    try:
        with _PIL_IMAGE_OPEN(BytesIO(contents)) as source:
            if source.format not in accepted_formats:
                raise InvalidImage("Image content does not match its declared file type.")
            width, height = source.size
            if width < 1 or height < 1 or width * height > MAX_IMAGE_PIXELS:
                raise InvalidImage("Image dimensions are invalid or too large.")
            source.verify()
        with _PIL_IMAGE_OPEN(BytesIO(contents)) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.load()
            return image
    except InvalidImage:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise InvalidImage("Image is corrupt or cannot be decoded.") from error


def detect(image: Image.Image) -> dict[str, Any]:
    model = _load_model()
    try:
        result = model.predict(image, conf=CONFIDENCE_THRESHOLD, verbose=False)[0]
        names = model.names
        predictions: list[dict[str, Any]] = []
        counts = {"goat": 0, "sheep": 0}
        boxes = result.boxes
        if boxes is not None:
            for box in boxes:
                class_id = int(box.cls[0].item())
                class_name = str(names[class_id] if not isinstance(names, dict) else names[class_id]).strip().lower()
                if class_name not in counts:
                    continue
                confidence = float(box.conf[0].item())
                x1, y1, x2, y2 = [float(value) for value in box.xyxy[0].tolist()]
                predictions.append({
                    "class": class_name,
                    "confidence": round(confidence, 6),
                    "bbox": {
                        "x1": round(x1, 2), "y1": round(y1, 2),
                        "x2": round(x2, 2), "y2": round(y2, 2),
                    },
                })
                counts[class_name] += 1

        return {
            "success": True,
            "counts": {
                "goat": counts["goat"],
                "sheep": counts["sheep"],
                "total": len(predictions),
            },
            "predictions": predictions,
            "model_version": os.getenv("YOLO_MODEL_VERSION", "goat-sheep-yolo"),
            "image": {"width": image.width, "height": image.height},
        }
    except SpeciesModelUnavailable:
        raise
    except Exception as error:
        logger.exception("Goat/sheep inference failed: %s", error)
        raise RuntimeError("Inference failed.") from error
