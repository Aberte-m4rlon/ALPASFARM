import io
import json
import os
import unittest
import urllib.error
import urllib.request
from PIL import Image


class TestMLServer(unittest.TestCase):
    BASE_URL = os.getenv("ML_SERVER_TEST_URL", "http://127.0.0.1:8000")
    API_KEY = os.getenv("API_KEY", "")

    @staticmethod
    def _image_upload():
        image = Image.new("RGB", (224, 224), color="green")
        buffer = io.BytesIO()
        image.save(buffer, format="JPEG")
        boundary = "AlpasFarmBoundary"
        body = (
            f"--{boundary}\r\n"
            'Content-Disposition: form-data; name="image"; filename="test.jpg"\r\n'
            "Content-Type: image/jpeg\r\n\r\n"
        ).encode() + buffer.getvalue() + f"\r\n--{boundary}--\r\n".encode()
        return boundary, body

    def _send(self, request):
        try:
            with urllib.request.urlopen(request, timeout=2) as response:
                return response.status, response.read()
        except urllib.error.HTTPError as error:
            return error.code, error.read()
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            self.skipTest("FastAPI server is not running on the configured test URL.")

    def test_01_health_check(self):
        request = urllib.request.Request(self.BASE_URL + "/health")
        status, body = self._send(request)
        self.assertEqual(status, 200)
        data = json.loads(body)
        self.assertIn("model_loaded", data)
        self.assertIn("model_version", data)

    def test_02_predict_unauthorized(self):
        boundary, body = self._image_upload()
        headers = {"Content-Type": "multipart/form-data; boundary=" + boundary}
        status, _ = self._send(urllib.request.Request(
            self.BASE_URL + "/api/v1/predict", data=body, headers=headers, method="POST"
        ))
        self.assertEqual(status, 401)

        headers["X-API-Key"] = "invalid-test-key"
        status, _ = self._send(urllib.request.Request(
            self.BASE_URL + "/api/v1/predict", data=body, headers=headers, method="POST"
        ))
        self.assertEqual(status, 401)

    def test_03_predict_success(self):
        if not self.API_KEY:
            self.skipTest("Set API_KEY in the test environment to exercise the legacy endpoint.")
        boundary, body = self._image_upload()
        headers = {
            "Content-Type": "multipart/form-data; boundary=" + boundary,
            "X-API-Key": self.API_KEY,
        }
        status, response_body = self._send(urllib.request.Request(
            self.BASE_URL + "/api/v1/predict", data=body, headers=headers, method="POST"
        ))
        self.assertEqual(status, 200)
        data = json.loads(response_body)
        self.assertTrue(data["success"])
        self.assertIn("species", data)
        self.assertIn("health_status", data)
        self.assertIn("predictions", data)
        self.assertIn("quality_report", data)
        self.assertIn("processing_time_ms", data)


if __name__ == "__main__":
    unittest.main()
