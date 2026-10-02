import os
from dotenv import load_dotenv

load_dotenv()

# Server Security
# Secrets are always supplied by the hosting environment; never use a shipped default.
API_KEY = os.getenv("API_KEY", "")
SPECIES_API_KEY = os.getenv("SPECIES_API_KEY", "")
_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,https://alpasfarm.vercel.app",
)
ALLOWED_ORIGINS = [origin.strip().rstrip("/") for origin in _origins.split(",") if origin.strip() and origin.strip() != "*"]
if not ALLOWED_ORIGINS:
    ALLOWED_ORIGINS = ["http://localhost:5173"]

# Model Config
MODEL_VERSION = os.getenv("MODEL_VERSION", "goat-health-v1.0")
CONFIDENCE_THRESHOLD = float(os.getenv("CONFIDENCE_THRESHOLD", "0.52"))
MAX_IMAGE_SIZE_MB = int(os.getenv("MAX_IMAGE_SIZE_MB", "10"))
