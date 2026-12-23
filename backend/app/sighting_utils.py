from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.geo_privacy import VALID_CATEGORIES, compute_public_coordinates, slugify_name
from app.models import Sighting, Species
from app.schemas import (
    IdSuggestionOut,
    SightingDetailOut,
    SightingSummaryOut,
    VerificationLogOut,
)


def is_sighting_effectively_sensitive(sighting: Sighting) -> bool:
    species_sensitive = bool(sighting.species and sighting.species.is_sensitive)
    return bool(sighting.is_sensitive or species_sensitive)


def sync_sighting_public_coords(sighting: Sighting) -> None:
    """Keep public_latitude/longitude/blur_radius synchronized with effective sensitivity."""
    sensitive = is_sighting_effectively_sensitive(sighting)
    pub_lat, pub_lng, blur_m = compute_public_coordinates(
        sighting.latitude, sighting.longitude, sensitive
    )
    sighting.is_sensitive = sensitive
    sighting.public_latitude = pub_lat
    sighting.public_longitude = pub_lng
    sighting.location_blur_radius_m = blur_m


def find_or_create_species(
    db: Session,
    common_name: str,
    scientific_name: str | None,
    category: str,
) -> Species:
    cleaned_common = common_name.strip()
    cleaned_sci = scientific_name.strip() if scientific_name and scientific_name.strip() else None
    normalized_cat = category.strip().lower()
    if normalized_cat not in VALID_CATEGORIES:
        normalized_cat = "other"

    existing = db.scalar(
        select(Species).where(func.lower(Species.common_name) == cleaned_common.lower())
    )
    if existing is not None:
        if cleaned_sci and not existing.scientific_name:
            existing.scientific_name = cleaned_sci
        return existing

    base_slug = slugify_name(cleaned_common)
    slug = base_slug
    counter = 2
    while db.scalar(select(Species.id).where(Species.slug == slug)) is not None:
        slug = f"{base_slug}-{counter}"
        counter += 1

    species = Species(
        slug=slug,
        common_name=cleaned_common,
        scientific_name=cleaned_sci,
        category=normalized_cat,
        is_sensitive=False,
        is_demo=False,
    )
    db.add(species)
    db.flush()
    return species


def serialize_sighting_summary(sighting: Sighting) -> SightingSummaryOut:
    sensitive = is_sighting_effectively_sensitive(sighting)
    # Never expose raw exact coordinates or exact location name once sensitive,
    # regardless of the requesting user's role.
    if sensitive:
        lat = sighting.public_latitude
        lng = sighting.public_longitude
        blur_m = sighting.location_blur_radius_m or 300
        loc_name = "Protected Campus Zone (Location Hidden)"
    else:
        lat = sighting.latitude
        lng = sighting.longitude
        blur_m = 0
        loc_name = sighting.location_name

    open_or_total_suggestions = len(sighting.suggestions) if sighting.suggestions is not None else 0

    return SightingSummaryOut(
        id=sighting.id,
        observer_id=sighting.observer_id,
        observer_name=sighting.observer.name if sighting.observer else "Unknown observer",
        species_id=sighting.species_id,
        species_slug=sighting.species.slug if sighting.species else None,
        is_unknown=sighting.is_unknown,
        common_name=sighting.common_name,
        scientific_name=sighting.scientific_name,
        category=sighting.category,
        photo_path=sighting.photo_path,
        latitude=lat,
        longitude=lng,
        location_blur_radius_m=blur_m,
        location_hidden=sensitive,
        location_name=loc_name,
        observed_at=sighting.observed_at,
        notes=sighting.notes,
        status=sighting.status,
        verifier_note=sighting.verifier_note,
        verified_at=sighting.verified_at,
        is_demo=sighting.is_demo,
        suggestion_count=open_or_total_suggestions,
        created_at=sighting.created_at,
    )


def serialize_sighting_detail(sighting: Sighting) -> SightingDetailOut:
    summary = serialize_sighting_summary(sighting)
    suggestions = [
        IdSuggestionOut(
            id=s.id,
            sighting_id=s.sighting_id,
            suggested_by=s.suggested_by,
            suggester_name=s.suggester.name if s.suggester else "Campus user",
            suggested_common_name=s.suggested_common_name,
            suggested_scientific_name=s.suggested_scientific_name,
            suggested_category=s.suggested_category,
            rationale=s.rationale,
            status=s.status,
            reviewed_by=s.reviewed_by,
            reviewer_name=s.reviewer.name if s.reviewer else None,
            reviewed_at=s.reviewed_at,
            created_at=s.created_at,
        )
        for s in sorted(sighting.suggestions, key=lambda row: row.created_at, reverse=True)
    ]
    logs = [
        VerificationLogOut(
            id=log.id,
            sighting_id=log.sighting_id,
            actor_id=log.actor_id,
            actor_name=log.actor.name if log.actor else "System",
            action=log.action,
            previous_values=log.previous_values,
            new_values=log.new_values,
            note=log.note,
            created_at=log.created_at,
        )
        for log in sorted(sighting.logs, key=lambda row: row.created_at, reverse=True)
    ]
    return SightingDetailOut(
        **summary.model_dump(),
        submitted_common_name=sighting.submitted_common_name,
        submitted_scientific_name=sighting.submitted_scientific_name,
        submitted_category=sighting.submitted_category,
        verifier_name=sighting.verifier.name if sighting.verifier else None,
        suggestions=suggestions,
        logs=logs,
    )
