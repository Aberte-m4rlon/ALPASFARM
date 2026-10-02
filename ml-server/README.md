# AlpasFarm ML server

This FastAPI service has a strict goat/sheep detection endpoint for a privately hosted Ultralytics YOLO model. It never substitutes ImageNet MobileNet or random weights when the goat/sheep weights are missing.

## Restore the existing weights

The repo does not contain the requested Colab artifact:

`/content/AlpasFarm_Results/AlpasFarm_GoatSheep_V1/weights/best.pt`

Restore that exact trained file from its private artifact storage into `ml-server/models/best.pt`, or set `YOLO_SPECIES_MODEL_PATH` to the secure mounted location. Model files are git-ignored. Do not commit the weights.

The current web camera flow uses the repository's existing `public/models/goat_sheep_yolov8n.onnx` detector. The checked-in audit identifies it as a YOLOv8n goat/sheep species detector. It is distinct from the missing `best.pt`; this service will identify its actual class list at load time and only reports ready if those classes are exactly `goat` and `sheep`.

## Local run

Use Python 3.10 or later. From this directory:

```powershell
python -m venv .venv
.venv\\Scripts\\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Set a unique random `SPECIES_API_KEY` and a private weights path in `.env`. The example contains empty secret values by design.

## Species API

- `GET /api/v1/detect/health` reports `model_unavailable` until private weights load successfully.
- `POST /api/v1/detect` accepts JPG/JPEG, PNG, or WebP as multipart field `image`.
- Authenticate with `X-API-Key: <SPECIES_API_KEY>`.
- Limits: 10 MiB upload and 20 megapixels by default. Configure `MAX_IMAGE_BYTES` and `MAX_IMAGE_PIXELS`.
- Responses contain goat/sheep/total counts and class, confidence, and absolute pixel bounding boxes.
- Invalid images return 422, oversized images return 413, missing weights or secret return 503, and invalid API keys return 401.

The service validates that model metadata contains exactly the goat and sheep classes. Inference errors are returned as safe error messages. It does not infer individual identity; a farm-verified QR scan does that.

## Production environment

Configure these values on the Python host, never as `VITE_*` values:

| Variable | Purpose |
|---|---|
| `SPECIES_API_KEY` | Private server-to-server API secret |
| `YOLO_SPECIES_MODEL_PATH` | Secure mounted path to the restored `best.pt` |
| `YOLO_MODEL_VERSION` | Optional display/version label |
| `ALLOWED_ORIGINS` | Comma-separated exact frontend origins; wildcard origins are ignored |
| `MAX_IMAGE_BYTES` | Optional upload limit |
| `MAX_IMAGE_PIXELS` | Optional decoded dimension limit |
| `YOLO_CONFIDENCE_THRESHOLD` | Optional detection threshold |

Keep model storage private and mount it at runtime. The detector endpoint is not a Vercel Python function; deploy this folder to a Python host with persistent access to the model artifact.

## Legacy endpoint

`POST /api/v1/predict` is an older health-screening experiment and is separate from species detection. It requires `API_KEY`. The Smart Gate uses QR-verified identity plus the current YOLO species model; it does not use that legacy health endpoint.

## Checks

Run the available API unit tests with:

```powershell
python -m unittest discover -s tests -v
```

Real model inference cannot be tested until the original private `best.pt` file is restored.
