# ── main.py ── AlpasFarm ML Inference Server ──────────────────────────────────
# NOTE: The Python 3.14 monkey-patch is NOT applied here because the Docker
#       image uses Python 3.10-slim. The patch would break _eval_type on 3.10.
#       It is only needed when running locally with Python 3.14+.

import os
import sys
import time
import logging
import threading
from io import BytesIO
from PIL import Image

# Apply monkey-patch ONLY on Python 3.14+
if sys.version_info >= (3, 14):
    import typing
    _orig_eval_type = getattr(typing, "_eval_type", None)
    if _orig_eval_type:
        def _patched_eval_type(t, globalns=None, localns=None, type_params=None, *args, **kwargs):
            kwargs.pop("prefer_fwd_module", None)
            try:
                return _orig_eval_type(t, globalns, localns, type_params, *args, **kwargs)
            except TypeError:
                return _orig_eval_type(t, globalns, localns)
        typing._eval_type = _patched_eval_type

from fastapi import FastAPI, UploadFile, File, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool
from app.model_loader import ModelLoader
from app.inference import run_predictions
from app.species_detector import (
    MAX_IMAGE_BYTES,
    InvalidImage,
    SpeciesModelUnavailable,
    decode_image,
    detect as detect_goat_sheep,
    load_species_model,
    model_status as goat_sheep_model_status,
    verify_species_api_key,
)
from app import config, schemas

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ml-server")

app = FastAPI(
    title="AlpasFarm ML Inference Server",
    description="Dedicated production server for livestock camera scanner computer vision.",
    version="1.0.0"
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

# Background model loading — non-blocking so Cloud Run health check passes immediately
def _load_model_background():
    try:
        load_species_model()
        logger.info("Strict goat/sheep detector loaded in background.")
    except SpeciesModelUnavailable as e:
        logger.info("Strict goat/sheep detector is unavailable: %s", e)
    try:
        loader = ModelLoader()
        loader.load_model()
        logger.info("ML model loaded successfully in background thread.")
    except Exception as e:
        logger.error(f"Background model loading failed: {e}")

@app.on_event("startup")
async def startup_event():
    logger.info("FastAPI server starting — launching background model loader...")
    thread = threading.Thread(target=_load_model_background, daemon=True)
    thread.start()
    logger.info("ML server startup completed (model loading in background).")

# API Key Validation Helper
def verify_api_key(x_api_key: str = Header(None)):
    if not x_api_key or x_api_key != config.API_KEY:
        logger.warning("Unauthorized access attempt rejected.")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-API-Key authentication header."
        )

# ── Endpoints ─────────────────────────────────────────────────────────────────

@app.get("/health", response_model=schemas.HealthResponse)
async def health():
    loader = ModelLoader()
    engine = "yolov8" if loader.yolo_model is not None else ("mobilenet_v2" if loader.model is not None else "loading")
    return schemas.HealthResponse(
        status="healthy",
        model_loaded=(loader.yolo_model is not None or loader.model is not None),
        model_version="goat-yolov8-v2.0" if loader.yolo_model is not None else config.MODEL_VERSION,
        detection_engine=engine
    )


@app.get("/api/v1/detect/health")
async def species_detector_health():
    """Load and report only the configured goat/sheep detector; no fallback is reported as ready."""
    model = goat_sheep_model_status()
    if model["weights_present"] and not model["model_loaded"]:
        try:
            await run_in_threadpool(load_species_model)
        except SpeciesModelUnavailable:
            pass
    model = goat_sheep_model_status()
    return {
        "status": "ready" if model["model_loaded"] else "model_unavailable",
        "model_loaded": model["model_loaded"],
        "weights_present": model["weights_present"],
        "model_version": model["version"],
        "classes": model["classes"],
    }


@app.post("/api/v1/detect")
async def detect_registered_species(
    image: UploadFile = File(...),
    x_api_key: str | None = Header(default=None),
):
    """Detect goat/sheep boxes only when the configured private weights are available."""
    try:
        verify_species_api_key(x_api_key)
    except PermissionError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or missing API key.")
    except SpeciesModelUnavailable:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Species detector is not configured.")

    contents = await image.read(MAX_IMAGE_BYTES + 1)
    await image.close()
    if len(contents) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Image exceeds the upload limit.")
    try:
        decoded = decode_image(contents, image.content_type)
    except InvalidImage as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error))

    try:
        return await run_in_threadpool(detect_goat_sheep, decoded)
    except SpeciesModelUnavailable:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Species detector is not configured.")
    except RuntimeError:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Species inference failed.")


@app.post("/api/v1/predict", response_model=schemas.PredictResponse)
async def predict(
    image: UploadFile = File(...),
    x_api_key: str = Header(None)
):
    # Verify API key
    verify_api_key(x_api_key)

    # Validate image mime type
    if not image.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File uploaded is not a valid image."
        )

    # Read image data
    try:
        contents = await image.read()
        # Verify file size limit
        file_size_mb = len(contents) / (1024 * 1024)
        if file_size_mb > config.MAX_IMAGE_SIZE_MB:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Image size {file_size_mb:.2f}MB exceeds limit of {config.MAX_IMAGE_SIZE_MB}MB."
            )
            
        img = Image.open(BytesIO(contents))
    except Exception as e:
        logger.error(f"Image load failure: {e}")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Malformed or corrupt image file."
        )

    # Run heavy model inference
    try:
        result = run_predictions(img)
        return schemas.PredictResponse(**result)
    except Exception as e:
        logger.error(f"Inference error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Model inference failed: {str(e)}"
        )
