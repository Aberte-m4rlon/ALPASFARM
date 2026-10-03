import io
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from PIL import Image

from app import species_detector


class SpeciesDetectorValidationTests(unittest.TestCase):
    @staticmethod
    def image_bytes(image_format="JPEG", size=(64, 48)):
        output = io.BytesIO()
        Image.new("RGB", size, color=(90, 150, 80)).save(output, format=image_format)
        return output.getvalue()

    def test_accepts_jpeg_and_returns_rgb_image(self):
        image = species_detector.decode_image(self.image_bytes(), "image/jpeg")
        self.assertEqual(image.mode, "RGB")
        self.assertEqual(image.size, (64, 48))

    def test_accepts_png_and_webp(self):
        for image_format, mime_type in (("PNG", "image/png"), ("WEBP", "image/webp")):
            with self.subTest(image_format=image_format):
                image = species_detector.decode_image(self.image_bytes(image_format), mime_type)
                self.assertEqual(image.mode, "RGB")

    def test_rejects_unsupported_mime_type(self):
        with self.assertRaises(species_detector.InvalidImage):
            species_detector.decode_image(self.image_bytes(), "image/gif")

    def test_rejects_mismatched_image_content(self):
        with self.assertRaises(species_detector.InvalidImage):
            species_detector.decode_image(self.image_bytes("PNG"), "image/jpeg")

    def test_rejects_corrupt_bytes_when_pillow_open_is_monkeypatched(self):
        original_open = species_detector._PIL_IMAGE_OPEN

        def patched_open(*args, **kwargs):
            try:
                return original_open(*args, **kwargs)
            except Exception as error:
                raise RuntimeError("optional image plugin unavailable") from error

        with patch.object(Image, "open", patched_open):
            with self.assertRaises(species_detector.InvalidImage):
                species_detector.decode_image(b"not-an-image", "image/jpeg")

    def test_rejects_upload_over_limit(self):
        with patch.object(species_detector, "MAX_IMAGE_BYTES", 12):
            with self.assertRaises(species_detector.InvalidImage):
                species_detector.decode_image(self.image_bytes(), "image/jpeg")

    def test_rejects_excessive_image_dimensions(self):
        with patch.object(species_detector, "MAX_IMAGE_PIXELS", 100):
            with self.assertRaises(species_detector.InvalidImage):
                species_detector.decode_image(self.image_bytes(size=(20, 20)), "image/jpeg")

    def test_missing_weights_fails_closed(self):
        with tempfile.TemporaryDirectory() as directory:
            missing_weights = Path(directory) / "best.pt"
            with patch.object(species_detector, "MODEL_PATH", missing_weights):
                self.assertFalse(species_detector.model_status()["weights_present"])
                with self.assertRaises(species_detector.SpeciesModelUnavailable):
                    species_detector._load_model()

    def test_api_key_comes_from_environment_and_uses_constant_time_comparison(self):
        with patch.dict(os.environ, {"SPECIES_API_KEY": "unit-test-only-secret"}):
            species_detector.verify_species_api_key("unit-test-only-secret")
            with self.assertRaises(PermissionError):
                species_detector.verify_species_api_key("incorrect")
        with patch.dict(os.environ, {"SPECIES_API_KEY": ""}):
            with self.assertRaises(species_detector.SpeciesModelUnavailable):
                species_detector.verify_species_api_key("unit-test-only-secret")


class _FakeScalar:
    def __init__(self, value):
        self.value = value

    def item(self):
        return self.value


class _FakeCoordinates:
    def __init__(self, values):
        self.values = values

    def tolist(self):
        return self.values


class _FakeBox:
    def __init__(self, class_id, confidence, coordinates):
        self.cls = [_FakeScalar(class_id)]
        self.conf = [_FakeScalar(confidence)]
        self.xyxy = [_FakeCoordinates(coordinates)]


class _FakeSpeciesModel:
    names = {0: "goat", 1: "sheep"}

    def __init__(self, boxes):
        self.boxes = boxes

    def predict(self, image, conf, verbose):
        return [SimpleNamespace(boxes=self.boxes)]


class SpeciesDetectionResponseTests(unittest.TestCase):
    def test_goat_prediction_has_count_confidence_and_pixel_box(self):
        model = _FakeSpeciesModel([_FakeBox(0, 0.91, [2, 3, 40, 45])])
        with patch.object(species_detector, "_model", model):
            result = species_detector.detect(Image.new("RGB", (64, 48)))
        self.assertEqual(result["counts"], {"goat": 1, "sheep": 0, "total": 1})
        self.assertEqual(result["predictions"][0]["class"], "goat")
        self.assertEqual(result["predictions"][0]["bbox"], {"x1": 2.0, "y1": 3.0, "x2": 40.0, "y2": 45.0})
        self.assertEqual(result["predictions"][0]["confidence"], 0.91)

    def test_sheep_prediction_is_not_reported_as_a_goat(self):
        model = _FakeSpeciesModel([_FakeBox(1, 0.88, [5, 6, 30, 38])])
        with patch.object(species_detector, "_model", model):
            result = species_detector.detect(Image.new("RGB", (64, 48)))
        self.assertEqual(result["counts"], {"goat": 0, "sheep": 1, "total": 1})
        self.assertEqual(result["predictions"][0]["class"], "sheep")

    def test_empty_detection_returns_zero_counts(self):
        model = _FakeSpeciesModel([])
        with patch.object(species_detector, "_model", model):
            result = species_detector.detect(Image.new("RGB", (64, 48)))
        self.assertEqual(result["counts"], {"goat": 0, "sheep": 0, "total": 0})
        self.assertEqual(result["predictions"], [])


if __name__ == "__main__":
    unittest.main()
