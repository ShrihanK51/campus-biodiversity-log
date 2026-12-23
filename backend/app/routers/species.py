from collections import Counter
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Sighting, Species
from app.schemas import SpeciesDetailOut, SpeciesMonthlyCount, SpeciesSummaryOut
from app.sighting_utils import serialize_sighting_summary


router = APIRouter(prefix="/api/species", tags=["species"])


def _build_species_summary(sp: Species) -> SpeciesSummaryOut:
    active_sightings = [s for s in sp.sightings if s.status != "rejected"]
    active_sightings.sort(key=lambda s: (s.observed_at, s.created_at), reverse=True)
    verified = [s for s in active_sightings if s.status in ("verified", "corrected")]
    latest = active_sightings[0].observed_at if active_sightings else None
    cover = active_sightings[0].photo_path if active_sightings else None
    return SpeciesSummaryOut(
        id=sp.id,
        slug=sp.slug,
        common_name=sp.common_name,
        scientific_name=sp.scientific_name,
        category=sp.category,
        conservation_status=sp.conservation_status,
        is_sensitive=sp.is_sensitive,
        description=sp.description,
        habitat_notes=sp.habitat_notes,
        is_demo=sp.is_demo,
        sighting_count=len(active_sightings),
        verified_count=len(verified),
        latest_observed_at=latest,
        cover_photo_path=cover,
    )


@router.get("", response_model=list[SpeciesSummaryOut])
def list_species(
    db: Annotated[Session, Depends(get_db)],
    category: str | None = Query(default=None),
    search: str | None = Query(default=None),
    sensitive_only: bool = Query(default=False),
) -> list[SpeciesSummaryOut]:
    stmt = select(Species).options(selectinload(Species.sightings))

    if category:
        stmt = stmt.where(Species.category == category.strip().lower())
    if sensitive_only:
        stmt = stmt.where(Species.is_sensitive.is_(True))
    if search and search.strip():
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Species.common_name.ilike(term),
                Species.scientific_name.ilike(term),
                Species.description.ilike(term),
            )
        )

    rows = db.scalars(stmt).all()
    summaries = [_build_species_summary(sp) for sp in rows]
    summaries.sort(key=lambda item: (-item.sighting_count, item.common_name.lower()))
    return summaries


@router.get("/{slug}", response_model=SpeciesDetailOut)
def get_species_detail(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
) -> SpeciesDetailOut:
    stmt = (
        select(Species)
        .where(Species.slug == slug.strip().lower())
        .options(
            selectinload(Species.sightings).selectinload(Sighting.observer),
            selectinload(Species.sightings).selectinload(Sighting.species),
            selectinload(Species.sightings).selectinload(Sighting.suggestions),
        )
    )
    sp = db.scalar(stmt)
    if sp is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Species not found.",
        )

    summary = _build_species_summary(sp)
    active = [s for s in sp.sightings if s.status != "rejected"]
    active.sort(key=lambda s: (s.observed_at, s.created_at), reverse=True)

    first_obs = min((s.observed_at for s in active), default=None)
    observers = {s.observer_id for s in active}

    month_counts = Counter(s.observed_at.strftime("%Y-%m") for s in active)
    monthly_series = [
        SpeciesMonthlyCount(month=month, count=count)
        for month, count in sorted(month_counts.items())
    ]

    return SpeciesDetailOut(
        **summary.model_dump(),
        first_observed_at=first_obs,
        observer_count=len(observers),
        sightings=[serialize_sighting_summary(s) for s in active],
        monthly_counts=monthly_series,
    )
