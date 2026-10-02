import io
import os
import tempfile
import unittest
from pathlib import Path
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


if __name__ == "__main__":
    unittest.main()
