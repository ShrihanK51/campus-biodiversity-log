from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import IdSuggestion, Sighting, User, VerificationLog
from app.schemas import (
    SightingDetailOut,
    VerifierApproveRequest,
    VerifierCorrectRequest,
    VerifierRejectRequest,
    VerifierSensitivityRequest,
)
from app.security import require_verifier
from app.sighting_utils import (
    find_or_create_species,
    serialize_sighting_detail,
    sync_sighting_public_coords,
)


router = APIRouter(prefix="/api/verifier", tags=["verifier"])


def _load_sighting_for_review(db: Session, sighting_id: int) -> Sighting:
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
    return sighting


def _apply_species_sensitivity_cascade(db: Session, sighting: Sighting) -> None:
    if sighting.species is None:
        return
    sighting.species.is_sensitive = True
    linked_rows = db.scalars(
        select(Sighting)
        .where(Sighting.species_id == sighting.species.id)
        .options(selectinload(Sighting.species))
    ).all()
    for row in linked_rows:
        sync_sighting_public_coords(row)


@router.get("/queue", response_model=list[SightingDetailOut])
def get_verifier_queue(
    db: Annotated[Session, Depends(get_db)],
    _verifier: Annotated[User, Depends(require_verifier)],
    status_filter: str = Query(default="all_open", alias="status"),
) -> list[SightingDetailOut]:
    stmt = (
        select(Sighting)
        .options(
            selectinload(Sighting.observer),
            selectinload(Sighting.verifier),
            selectinload(Sighting.species),
            selectinload(Sighting.suggestions).selectinload(IdSuggestion.suggester),
            selectinload(Sighting.suggestions).selectinload(IdSuggestion.reviewer),
            selectinload(Sighting.logs).selectinload(VerificationLog.actor),
        )
        .order_by(Sighting.created_at.desc())
    )

    normalized = status_filter.strip().lower()
    if normalized == "all_open":
        stmt = stmt.where(Sighting.status.in_(["pending", "needs_id"]))
    elif normalized == "reviewed":
        stmt = stmt.where(Sighting.status.in_(["verified", "corrected", "rejected"]))
    elif normalized != "all":
        stmt = stmt.where(Sighting.status == normalized)

    rows = db.scalars(stmt.limit(200)).all()
    return [serialize_sighting_detail(row) for row in rows]


@router.post("/sightings/{sighting_id}/approve", response_model=SightingDetailOut)
def approve_sighting(
    sighting_id: int,
    payload: VerifierApproveRequest,
    db: Annotated[Session, Depends(get_db)],
    verifier: Annotated[User, Depends(require_verifier)],
) -> SightingDetailOut:
    sighting = _load_sighting_for_review(db, sighting_id)
    if sighting.is_unknown or sighting.common_name.strip().lower() == "unknown":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unknown sightings require accepting a suggested ID or correcting the species first.",
        )

    prev = {
        "status": sighting.status,
        "is_sensitive": sighting.is_sensitive,
        "common_name": sighting.common_name,
    }

    if sighting.species is None:
        species = find_or_create_species(
            db, sighting.common_name, sighting.scientific_name, sighting.category
        )
        sighting.species = species
        sighting.species_id = species.id

    sighting.status = "verified"
    sighting.verified_by = verifier.id
    sighting.verified_at = datetime.now(timezone.utc)
    if payload.note and payload.note.strip():
        sighting.verifier_note = payload.note.strip()

    if payload.mark_sensitive is not None:
        sighting.is_sensitive = payload.mark_sensitive
    if payload.mark_species_sensitive and sighting.species is not None:
        _apply_species_sensitivity_cascade(db, sighting)
    else:
        sync_sighting_public_coords(sighting)

    db.add(
        VerificationLog(
            sighting_id=sighting.id,
            actor_id=verifier.id,
            action="approved",
            previous_values=prev,
            new_values={
                "status": sighting.status,
                "is_sensitive": sighting.is_sensitive,
                "common_name": sighting.common_name,
            },
            note=sighting.verifier_note,
        )
    )
    db.commit()
    return serialize_sighting_detail(_load_sighting_for_review(db, sighting_id))


@router.post("/sightings/{sighting_id}/correct", response_model=SightingDetailOut)
def correct_sighting(
    sighting_id: int,
    payload: VerifierCorrectRequest,
    db: Annotated[Session, Depends(get_db)],
    verifier: Annotated[User, Depends(require_verifier)],
) -> SightingDetailOut:
    sighting = _load_sighting_for_review(db, sighting_id)
    prev = {
        "status": sighting.status,
        "common_name": sighting.common_name,
        "scientific_name": sighting.scientific_name,
        "category": sighting.category,
        "is_sensitive": sighting.is_sensitive,
    }

    species = find_or_create_species(
        db, payload.common_name, payload.scientific_name, payload.category
    )
    sighting.species = species
    sighting.species_id = species.id
    sighting.is_unknown = False
    sighting.common_name = species.common_name
    sighting.scientific_name = payload.scientific_name or species.scientific_name
    sighting.category = payload.category
    sighting.status = "corrected"
    sighting.verified_by = verifier.id
    sighting.verified_at = datetime.now(timezone.utc)
    sighting.verifier_note = payload.note

    if payload.mark_sensitive is not None:
        sighting.is_sensitive = payload.mark_sensitive
    if payload.mark_species_sensitive:
        _apply_species_sensitivity_cascade(db, sighting)
    else:
        sync_sighting_public_coords(sighting)

    db.add(
        VerificationLog(
            sighting_id=sighting.id,
            actor_id=verifier.id,
            action="corrected",
            previous_values=prev,
            new_values={
                "status": sighting.status,
                "common_name": sighting.common_name,
                "scientific_name": sighting.scientific_name,
                "category": sighting.category,
                "is_sensitive": sighting.is_sensitive,
            },
            note=payload.note,
        )
    )
    db.commit()
    return serialize_sighting_detail(_load_sighting_for_review(db, sighting_id))


@router.post(
    "/sightings/{sighting_id}/accept-suggestion/{suggestion_id}",
    response_model=SightingDetailOut,
)
def accept_suggestion(
    sighting_id: int,
    suggestion_id: int,
    payload: VerifierApproveRequest,
    db: Annotated[Session, Depends(get_db)],
    verifier: Annotated[User, Depends(require_verifier)],
) -> SightingDetailOut:
    sighting = _load_sighting_for_review(db, sighting_id)
    chosen = next((s for s in sighting.suggestions if s.id == suggestion_id), None)
    if chosen is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="ID suggestion not found for this sighting.",
        )

    now_utc = datetime.now(timezone.utc)
    prev = {
        "status": sighting.status,
        "common_name": sighting.common_name,
        "scientific_name": sighting.scientific_name,
        "category": sighting.category,
    }

    was_unknown = sighting.is_unknown
    species = find_or_create_species(
        db,
        chosen.suggested_common_name,
        chosen.suggested_scientific_name,
        chosen.suggested_category,
    )
    sighting.species = species
    sighting.species_id = species.id
    sighting.is_unknown = False
    sighting.common_name = species.common_name
    sighting.scientific_name = chosen.suggested_scientific_name or species.scientific_name
    sighting.category = chosen.suggested_category
    sighting.status = "verified" if was_unknown else "corrected"
    sighting.verified_by = verifier.id
    sighting.verified_at = now_utc
    sighting.verifier_note = (
        payload.note.strip()
        if payload.note and payload.note.strip()
        else f"Accepted community ID suggestion by {chosen.suggester.name}."
    )

    for sug in sighting.suggestions:
        if sug.id == chosen.id:
            sug.status = "accepted"
            sug.reviewed_by = verifier.id
            sug.reviewed_at = now_utc
        elif sug.status == "open":
            sug.status = "declined"
            sug.reviewed_by = verifier.id
            sug.reviewed_at = now_utc

    if payload.mark_sensitive is not None:
        sighting.is_sensitive = payload.mark_sensitive
    if payload.mark_species_sensitive:
        _apply_species_sensitivity_cascade(db, sighting)
    else:
        sync_sighting_public_coords(sighting)

    db.add(
        VerificationLog(
            sighting_id=sighting.id,
            actor_id=verifier.id,
            action="approved" if was_unknown else "corrected",
            previous_values=prev,
            new_values={
                "status": sighting.status,
                "common_name": sighting.common_name,
                "scientific_name": sighting.scientific_name,
                "category": sighting.category,
                "accepted_suggestion_id": chosen.id,
            },
            note=sighting.verifier_note,
        )
    )
    db.commit()
    return serialize_sighting_detail(_load_sighting_for_review(db, sighting_id))


@router.post("/sightings/{sighting_id}/reject", response_model=SightingDetailOut)
def reject_sighting(
    sighting_id: int,
    payload: VerifierRejectRequest,
    db: Annotated[Session, Depends(get_db)],
    verifier: Annotated[User, Depends(require_verifier)],
) -> SightingDetailOut:
    sighting = _load_sighting_for_review(db, sighting_id)
    prev = {"status": sighting.status}
    sighting.status = "rejected"
    sighting.verified_by = verifier.id
    sighting.verified_at = datetime.now(timezone.utc)
    sighting.verifier_note = payload.note

    db.add(
        VerificationLog(
            sighting_id=sighting.id,
            actor_id=verifier.id,
            action="rejected",
            previous_values=prev,
            new_values={"status": "rejected"},
            note=payload.note,
        )
    )
    db.commit()
    return serialize_sighting_detail(_load_sighting_for_review(db, sighting_id))


@router.post("/sightings/{sighting_id}/sensitivity", response_model=SightingDetailOut)
def update_sensitivity(
    sighting_id: int,
    payload: VerifierSensitivityRequest,
    db: Annotated[Session, Depends(get_db)],
    verifier: Annotated[User, Depends(require_verifier)],
) -> SightingDetailOut:
    sighting = _load_sighting_for_review(db, sighting_id)
    prev = {
        "is_sensitive": sighting.is_sensitive,
        "species_sensitive": bool(sighting.species and sighting.species.is_sensitive),
    }

    if payload.apply_to_species and sighting.species is not None:
        sighting.species.is_sensitive = payload.is_sensitive
        linked_rows = db.scalars(
            select(Sighting)
            .where(Sighting.species_id == sighting.species.id)
            .options(selectinload(Sighting.species))
        ).all()
        for row in linked_rows:
            row.is_sensitive = payload.is_sensitive
            sync_sighting_public_coords(row)
    else:
        sighting.is_sensitive = payload.is_sensitive
        sync_sighting_public_coords(sighting)

    db.add(
        VerificationLog(
            sighting_id=sighting.id,
            actor_id=verifier.id,
            action="sensitivity_changed",
            previous_values=prev,
            new_values={
                "is_sensitive": sighting.is_sensitive,
                "species_sensitive": bool(sighting.species and sighting.species.is_sensitive),
            },
            note=payload.note or (
                "Exact location masked (300m zone)"
                if payload.is_sensitive
                else "Location sensitivity cleared"
            ),
        )
    )
    db.commit()
    return serialize_sighting_detail(_load_sighting_for_review(db, sighting_id))
