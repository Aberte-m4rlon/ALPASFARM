import os
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from app.main import species_detector_diagnostics, species_detector_health

from app import species_detector


class DiagnosticsApiTests(unittest.TestCase):
    def run_immediate_route(self, route):
        coroutine = route.__await__()
        try:
            coroutine.send(None)
        except StopIteration as completed:
            return completed.value
        self.fail("The route unexpectedly started asynchronous I/O.")

    def test_private_diagnostics_route_requires_the_server_api_key(self):
        with patch.dict(os.environ, {"SPECIES_API_KEY": "diagnostics-test-secret"}):
            with self.assertRaises(HTTPException) as denied:
                self.run_immediate_route(species_detector_diagnostics(None))
            allowed = self.run_immediate_route(
                species_detector_diagnostics("diagnostics-test-secret")
            )
        self.assertEqual(denied.exception.status_code, 401)
        self.assertIn("diagnostics", allowed)
        self.assertIn("successful_inferences_total", allowed["diagnostics"])

    def test_regular_health_does_not_include_aggregate_detector_metrics(self):
        with patch.object(species_detector, "_model", object()), patch(
            "app.main.goat_sheep_model_status",
            return_value={
                "model_loaded": False,
                "weights_present": False,
                "model_error": None,
                "version": "test",
                "classes": [],
                "model_sha256": None,
                "image_size": 640,
                "confidence_threshold": 0.25,
            },
        ):
            response = self.run_immediate_route(species_detector_health())
        self.assertNotIn("diagnostics", response)


if __name__ == "__main__":
    unittest.main()
