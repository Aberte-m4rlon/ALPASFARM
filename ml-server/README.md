# AlpasFarm ML server

This FastAPI service has a strict goat/sheep detection endpoint for a privately hosted Ultralytics YOLO model. It never substitutes ImageNet MobileNet or random weights when the goat/sheep weights are missing.

## Restore the existing weights

The original trained weights were found in the adjacent source checkout and copied exactly to this checkout:

`ml-server/models/best.pt`

The file metadata identifies YOLO11n (`yolo11n.yaml`) with exactly the `goat` and `sheep` classes. Model files are git-ignored. Do not retrain or commit these weights; production should mount the same private artifact and set `YOLO_SPECIES_MODEL_PATH` to its mounted path.

The Smart Gate camera flow sends frames to this backend and uses these private weights. The separate ONNX asset elsewhere in the repository is not a fallback for the gate. The service reports ready only when the loaded weights contain exactly the `goat` and `sheep` classes.

Real local endpoint inference has been verified on the project's goat and sheep side-view sample images: each produced one correctly classified detection. This confirms model loading and API response behavior, not field-camera accuracy.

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

In this workspace the configured goat/sheep detector reports loaded weights and exactly the expected classes. The original `best.pt` produced one goat on the checked-in goat side-view sample and one sheep on the sheep side-view sample. The 15 Python unit tests pass. In the separate legacy HTTP suite, health and unauthorized checks pass; the API-key-protected success check is skipped when `API_KEY` is not configured.
