from collections import Counter, defaultdict
import csv
from datetime import date
import io
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Sighting, Species
from app.schemas import (
    CategoryCountOut,
    DashboardAnalyticsOut,
    DashboardSummaryOut,
    MonthlyTrendPoint,
    TopSpeciesOut,
)
from app.sighting_utils import is_sighting_effectively_sensitive, serialize_sighting_summary


router = APIRouter(tags=["dashboard"])


def _safe_csv_cell(value: object) -> str:
    """Escape formula prefixes (=, +, -, @, tab, cr) to prevent CSV formula injection."""
    if value is None:
        return ""
    text = str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


def _apply_filters(
    stmt,
    *,
    category: str | None,
    status_filter: str | None,
    search: str | None,
    date_from: date | None,
    date_to: date | None,
):
    if category:
        stmt = stmt.where(Sighting.category == category.strip().lower())
    if status_filter:
        stmt = stmt.where(Sighting.status == status_filter.strip().lower())
    else:
        stmt = stmt.where(Sighting.status != "rejected")
    if date_from is not None:
        stmt = stmt.where(Sighting.observed_at >= date_from)
    if date_to is not None:
        stmt = stmt.where(Sighting.observed_at <= date_to)
    if search and search.strip():
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Sighting.common_name.ilike(term),
                Sighting.scientific_name.ilike(term),
                Sighting.notes.ilike(term),
            )
        )
    return stmt


@router.get("/api/dashboard/analytics", response_model=DashboardAnalyticsOut)
def get_dashboard_analytics(
    db: Annotated[Session, Depends(get_db)],
    category: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
) -> DashboardAnalyticsOut:
    stmt = (
        select(Sighting)
        .options(selectinload(Sighting.species), selectinload(Sighting.observer))
        .order_by(Sighting.observed_at.asc())
    )
    stmt = _apply_filters(
        stmt,
        category=category,
        status_filter=status_filter,
        search=search,
        date_from=date_from,
        date_to=date_to,
    )
    rows = db.scalars(stmt).all()

    verified_count = sum(1 for r in rows if r.status == "verified")
    corrected_count = sum(1 for r in rows if r.status == "corrected")
    pending_count = sum(1 for r in rows if r.status == "pending")
    needs_id_count = sum(1 for r in rows if r.status == "needs_id" or r.is_unknown)
    sensitive_count = sum(1 for r in rows if is_sighting_effectively_sensitive(r))
    species_ids = {r.species_id for r in rows if r.species_id is not None}
    observer_ids = {r.observer_id for r in rows}
    demo_count = sum(1 for r in rows if r.is_demo)

    summary = DashboardSummaryOut(
        total_sightings=len(rows),
        verified_count=verified_count,
        corrected_count=corrected_count,
        pending_count=pending_count,
        needs_id_count=needs_id_count,
        sensitive_sightings_count=sensitive_count,
        distinct_species_count=len(species_ids),
        observer_count=len(observer_ids),
        demo_sightings_count=demo_count,
    )

    monthly_buckets: dict[str, dict] = {}
    cat_counts: Counter[str] = Counter()
    species_counts: Counter[int] = Counter()
    species_lookup: dict[int, Species] = {}

    for row in rows:
        month_key = row.observed_at.strftime("%Y-%m")
        if month_key not in monthly_buckets:
            monthly_buckets[month_key] = {
                "total": 0,
                "verified": 0,
                "pending": 0,
                "needs_id": 0,
                "by_category": defaultdict(int),
            }
        b = monthly_buckets[month_key]
        b["total"] += 1
        if row.status in ("verified", "corrected"):
            b["verified"] += 1
        elif row.status == "needs_id" or row.is_unknown:
            b["needs_id"] += 1
        elif row.status == "pending":
            b["pending"] += 1
        b["by_category"][row.category] += 1

        cat_counts[row.category] += 1
        if row.species is not None:
            species_counts[row.species.id] += 1
            species_lookup[row.species.id] = row.species

    monthly_trends = [
        MonthlyTrendPoint(
            month=m,
            total=data["total"],
            verified=data["verified"],
            pending=data["pending"],
            needs_id=data["needs_id"],
            by_category=dict(data["by_category"]),
        )
        for m, data in sorted(monthly_buckets.items())
    ]

    category_breakdown = [
        CategoryCountOut(category=cat, count=cnt)
        for cat, cnt in cat_counts.most_common()
    ]

    top_species = []
    for sp_id, cnt in species_counts.most_common(8):
        sp = species_lookup[sp_id]
        top_species.append(
            TopSpeciesOut(
                slug=sp.slug,
                common_name=sp.common_name,
                scientific_name=sp.scientific_name,
                category=sp.category,
                is_sensitive=sp.is_sensitive,
                is_demo=sp.is_demo,
                count=cnt,
            )
        )

    return DashboardAnalyticsOut(
        summary=summary,
        monthly_trends=monthly_trends,
        category_breakdown=category_breakdown,
        top_species=top_species,
    )


@router.get("/api/export/sightings.csv")
def export_sightings_csv(
    db: Annotated[Session, Depends(get_db)],
    category: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
) -> StreamingResponse:
    stmt = (
        select(Sighting)
        .options(
            selectinload(Sighting.observer),
            selectinload(Sighting.species),
            selectinload(Sighting.suggestions),
        )
        .order_by(Sighting.observed_at.desc(), Sighting.id.desc())
    )
    stmt = _apply_filters(
        stmt,
        category=category,
        status_filter=status_filter,
        search=search,
        date_from=date_from,
        date_to=date_to,
    )
    rows = db.scalars(stmt).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "id",
            "common_name",
            "scientific_name",
            "category",
            "status",
            "is_unknown",
            "observed_at",
            "observer_name",
            "location_hidden",
            "location_blur_radius_m",
            "latitude",
            "longitude",
            "location_name",
            "notes",
            "verifier_note",
            "is_demo",
        ]
    )

    for row in rows:
        item = serialize_sighting_summary(row)
        writer.writerow(
            [
                item.id,
                _safe_csv_cell(item.common_name),
                _safe_csv_cell(item.scientific_name),
                _safe_csv_cell(item.category),
                _safe_csv_cell(item.status),
                "true" if item.is_unknown else "false",
                item.observed_at.isoformat(),
                _safe_csv_cell(item.observer_name),
                "true" if item.location_hidden else "false",
                item.location_blur_radius_m,
                item.latitude,
                item.longitude,
                _safe_csv_cell(item.location_name),
                _safe_csv_cell(item.notes),
                _safe_csv_cell(item.verifier_note),
                "true" if item.is_demo else "false",
            ]
        )

    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="campus-biodiversity-sightings.csv"'
        },
    )
