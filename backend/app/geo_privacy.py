import hashlib
import hmac
from io import BytesIO
from pathlib import Path
import re
import uuid

from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import settings


VALID_CATEGORIES: tuple[str, ...] = (
    "plant",
    "bird",
    "mammal",
    "reptile",
    "amphibian",
    "insect",
    "fungi",
    "other",
)

SENSITIVE_BLUR_RADIUS_M = 300
MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_IMAGE_DIM = 1600


def compute_public_coordinates(
    latitude: float,
    longitude: float,
    is_sensitive: bool,
) -> tuple[float, float, int]:
    """Return (public_lat, public_lng, blur_radius_m).

    For sensitive sightings, snaps to a ~300 m grid cell and applies a
    deterministic keyed offset inside the cell so repeated API requests
    never leak varying noise that could be averaged to triangulate the exact spot.
    """
    if not is_sensitive:
        return round(latitude, 6), round(longitude, 6), 0

    grid_deg = 0.0028  # ~310 m in latitude
    cell_lat = round(latitude / grid_deg) * grid_deg
    cell_lng = round(longitude / grid_deg) * grid_deg

    key = settings.jwt_secret_key.encode("utf-8")
    msg = f"{cell_lat:.5f}:{cell_lng:.5f}".encode("utf-8")
    digest = hmac.new(key, msg, hashlib.sha256).digest()

    # Deterministic offset in [-0.0007, +0.0007] degrees (~75 m) around grid center
    lat_unit = int.from_bytes(digest[:4], "big") / 0xFFFFFFFF
    lng_unit = int.from_bytes(digest[4:8], "big") / 0xFFFFFFFF
    offset_lat = (lat_unit - 0.5) * 0.0014
    offset_lng = (lng_unit - 0.5) * 0.0014

    masked_lat = max(-89.9, min(89.9, cell_lat + offset_lat))
    masked_lng = max(-179.9, min(179.9, cell_lng + offset_lng))
    return round(masked_lat, 5), round(masked_lng, 5), SENSITIVE_BLUR_RADIUS_M


def slugify_name(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")
    return slug or "species"


def sanitize_photo_to_jpeg(raw_bytes: bytes) -> tuple[str, bytes]:
    """Validate an uploaded image, strip EXIF/GPS metadata, and return (filename, jpeg_bytes)."""
    if not raw_bytes:
        raise ValueError("Uploaded photo is empty.")
    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("Photo exceeds the 10 MB upload limit.")

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(BytesIO(raw_bytes)) as img:
            transposed = ImageOps.exif_transpose(img)
            rgb = transposed.convert("RGB")
            rgb.thumbnail((MAX_IMAGE_DIM, MAX_IMAGE_DIM), Image.Resampling.LANCZOS)

            out_buf = BytesIO()
            # Saving a freshly converted RGB image without passing exif= strips all EXIF/GPS tags
            rgb.save(out_buf, format="JPEG", quality=86, optimize=True)
            jpeg_bytes = out_buf.getvalue()
    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError("Unsupported or corrupted image file.") from exc

    return f"{uuid.uuid4().hex}.jpg", jpeg_bytes


def sanitize_and_save_photo(raw_bytes: bytes, upload_root: Path) -> str:
    """Validate an uploaded image, strip EXIF/GPS metadata, and save as JPEG on disk."""
    filename, jpeg_bytes = sanitize_photo_to_jpeg(raw_bytes)
    target_dir = upload_root / "sightings"
    target_dir.mkdir(parents=True, exist_ok=True)
    (target_dir / filename).write_bytes(jpeg_bytes)
    return f"/uploads/sightings/{filename}"
