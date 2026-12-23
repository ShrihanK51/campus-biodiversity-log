from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.config import settings
from app.database import get_db
from app.geo_privacy import (
    VALID_CATEGORIES,
    compute_public_coordinates,
    sanitize_photo_to_jpeg,
)
from app.models import IdSuggestion, Sighting, Species, UploadedPhoto, User, VerificationLog
from app.schemas import (
    IdSuggestionCreate,
    IdSuggestionOut,
    SightingDetailOut,
    SightingSummaryOut,
)
from app.security import get_current_user
from app.sighting_utils import (
    find_or_create_species,
    serialize_sighting_detail,
    serialize_sighting_summary,
)


router = APIRouter(prefix="/api/sightings", tags=["sightings"])


@router.get("", response_model=list[SightingSummaryOut])
def list_sightings(
    db: Annotated[Session, Depends(get_db)],
    category: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    is_unknown: bool | None = Query(default=None),
    search: str | None = Query(default=None),
    species_slug: str | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    observer_id: int | None = Query(default=None),
    limit: int = Query(default=200, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[SightingSummaryOut]:
    stmt = (
        select(Sighting)
        .options(
            selectinload(Sighting.observer),
            selectinload(Sighting.species),
            selectinload(Sighting.suggestions),
        )
        .order_by(Sighting.observed_at.desc(), Sighting.created_at.desc())
    )

    if category:
        stmt = stmt.where(Sighting.category == category.strip().lower())
    if status_filter:
        stmt = stmt.where(Sighting.status == status_filter.strip().lower())
    if is_unknown is not None:
        stmt = stmt.where(Sighting.is_unknown.is_(is_unknown))
    if observer_id is not None:
        stmt = stmt.where(Sighting.observer_id == observer_id)
    if date_from is not None:
        stmt = stmt.where(Sighting.observed_at >= date_from)
    if date_to is not None:
        stmt = stmt.where(Sighting.observed_at <= date_to)
    if species_slug:
        stmt = stmt.join(Sighting.species).where(Species.slug == species_slug.strip().lower())
    if search and search.strip():
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Sighting.common_name.ilike(term),
                Sighting.scientific_name.ilike(term),
                Sighting.notes.ilike(term),
            )
        )

    rows = db.scalars(stmt.offset(offset).limit(limit)).all()
    return [serialize_sighting_summary(row) for row in rows]


@router.get("/{sighting_id}", response_model=SightingDetailOut)
def get_sighting(
    sighting_id: int,
    db: Annotated[Session, Depends(get_db)],
) -> SightingDetailOut:
    stmt = (
        select(Sighting)
        .where(Sighting.id == sighting_id)
        .options(
            selectinload(Sighting.observer),
            selectinload(Sighting.verifier),
            selectinload(Sighting.species),
            selectinload(Sighting.suggestions).selectinload(IdSuggestion.suggester),
            selectinload(Sighting.suggestions).selectinload(IdSuggestion.reviewer),
            selectinload(Sighting.logs).selectinload(VerificationLog.actor),
        )
    )
    sighting = db.scalar(stmt)
    if sighting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sighting not found.",
        )
    return serialize_sighting_detail(sighting)


@router.post("", response_model=SightingDetailOut, status_code=status.HTTP_201_CREATED)
async def create_sighting(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    photo: Annotated[UploadFile, File(...)],
    is_unknown: Annotated[bool, Form()] = False,
    common_name: Annotated[str, Form()] = "",
    scientific_name: Annotated[str | None, Form()] = None,
    category: Annotated[str, Form()] = "plant",
    latitude: Annotated[float, Form()] = 37.4275,
    longitude: Annotated[float, Form()] = -122.1697,
    location_name: Annotated[str | None, Form()] = None,
    observed_at: Annotated[date | None, Form()] = None,
    notes: Annotated[str | None, Form()] = None,
) -> SightingDetailOut:
    normalized_cat = category.strip().lower()
    if normalized_cat not in VALID_CATEGORIES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Category must be one of: {', '.join(VALID_CATEGORIES)}",
        )
    if not (-90.0 <= latitude <= 90.0) or not (-180.0 <= longitude <= 180.0):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Coordinates must be valid latitude/longitude values.",
        )

    cleaned_common = common_name.strip()
    cleaned_sci = scientific_name.strip() if scientific_name and scientific_name.strip() else None
    cleaned_loc = location_name.strip() if location_name and location_name.strip() else None
    cleaned_notes = notes.strip() if notes and notes.strip() else None
    obs_date = observed_at or date.today()

    if not is_unknown and len(cleaned_common) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Common name is required unless marked as Unknown.",
        )

    raw_bytes = await photo.read()
    try:
        photo_filename, jpeg_bytes = sanitize_photo_to_jpeg(raw_bytes)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    # Persist EXIF-stripped photo in PostgreSQL (durable across ephemeral container restarts)
    db.add(
        UploadedPhoto(
            filename=photo_filename,
            content_type="image/jpeg",
            data=jpeg_bytes,
        )
    )
    # Also cache locally on disk when writable
    local_dir = settings.upload_path / "sightings"
    local_dir.mkdir(parents=True, exist_ok=True)
    (local_dir / photo_filename).write_bytes(jpeg_bytes)
    photo_url = f"/uploads/sightings/{photo_filename}"

    if is_unknown:
        species = None
        display_common = "Unknown"
        display_sci = None
        initial_status = "needs_id"
        effective_sensitive = False
    else:
        species = find_or_create_species(db, cleaned_common, cleaned_sci, normalized_cat)
        display_common = species.common_name
        display_sci = cleaned_sci or species.scientific_name
        initial_status = "pending"
        effective_sensitive = bool(species.is_sensitive)

    pub_lat, pub_lng, blur_m = compute_public_coordinates(
        latitude, longitude, effective_sensitive
    )

    sighting = Sighting(
        observer_id=current_user.id,
        species_id=species.id if species else None,
        is_unknown=is_unknown,
        common_name=display_common,
        scientific_name=display_sci,
        category=normalized_cat,
        submitted_common_name=display_common,
        submitted_scientific_name=display_sci,
        submitted_category=normalized_cat,
        photo_path=photo_url,
        latitude=latitude,
        longitude=longitude,
        public_latitude=pub_lat,
        public_longitude=pub_lng,
        location_blur_radius_m=blur_m,
        location_name=cleaned_loc,
        observed_at=obs_date,
        notes=cleaned_notes,
        is_sensitive=effective_sensitive,
        status=initial_status,
        is_demo=False,
    )
    db.add(sighting)
    db.commit()

    return get_sighting(sighting.id, db)


@router.post(
    "/{sighting_id}/suggestions",
    response_model=IdSuggestionOut,
    status_code=status.HTTP_201_CREATED,
)
def suggest_id(
    sighting_id: int,
    payload: IdSuggestionCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> IdSuggestionOut:
    sighting = db.get(Sighting, sighting_id)
    if sighting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sighting not found.",
        )
    if sighting.status == "rejected":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot suggest IDs on a rejected sighting.",
        )

    suggestion = IdSuggestion(
        sighting_id=sighting.id,
        suggested_by=current_user.id,
        suggested_common_name=payload.suggested_common_name,
        suggested_scientific_name=payload.suggested_scientific_name,
        suggested_category=payload.suggested_category,
        rationale=payload.rationale,
        status="open",
    )
    db.add(suggestion)
    db.commit()
    db.refresh(suggestion)

    return IdSuggestionOut(
        id=suggestion.id,
        sighting_id=suggestion.sighting_id,
        suggested_by=suggestion.suggested_by,
        suggester_name=current_user.name,
        suggested_common_name=suggestion.suggested_common_name,
        suggested_scientific_name=suggestion.suggested_scientific_name,
        suggested_category=suggestion.suggested_category,
        rationale=suggestion.rationale,
        status=suggestion.status,
        reviewed_by=suggestion.reviewed_by,
        reviewer_name=None,
        reviewed_at=suggestion.reviewed_at,
        created_at=suggestion.created_at,
    )
