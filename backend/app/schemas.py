from datetime import date, datetime
import re
from typing import Any
from pydantic import BaseModel, Field, field_validator

from app.geo_privacy import VALID_CATEGORIES


EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class UserRegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=6, max_length=128)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Name must be at least 2 characters.")
        return cleaned

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not EMAIL_REGEX.match(cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned


class UserLoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        return value.strip().lower()


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    is_demo: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class DemoAccountInfo(BaseModel):
    label: str
    name: str
    email: str
    password: str
    role: str
    note: str


class HealthResponse(BaseModel):
    status: str
    database: str
    campus_name: str
    campus_center_lat: float
    campus_center_lng: float
    counts: dict[str, int]


class IdSuggestionCreate(BaseModel):
    suggested_common_name: str = Field(min_length=2, max_length=160)
    suggested_scientific_name: str | None = Field(default=None, max_length=200)
    suggested_category: str = Field(default="other", max_length=40)
    rationale: str | None = Field(default=None, max_length=1000)

    @field_validator("suggested_common_name")
    @classmethod
    def clean_common(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Suggested common name must be at least 2 characters.")
        return cleaned

    @field_validator("suggested_scientific_name", "rationale")
    @classmethod
    def clean_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("suggested_category")
    @classmethod
    def clean_category(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if cleaned not in VALID_CATEGORIES:
            raise ValueError(f"Category must be one of: {', '.join(VALID_CATEGORIES)}")
        return cleaned


class IdSuggestionOut(BaseModel):
    id: int
    sighting_id: int
    suggested_by: int
    suggester_name: str
    suggested_common_name: str
    suggested_scientific_name: str | None
    suggested_category: str
    rationale: str | None
    status: str
    reviewed_by: int | None
    reviewer_name: str | None
    reviewed_at: datetime | None
    created_at: datetime


class VerificationLogOut(BaseModel):
    id: int
    sighting_id: int
    actor_id: int | None
    actor_name: str
    action: str
    previous_values: dict[str, Any] | None
    new_values: dict[str, Any] | None
    note: str | None
    created_at: datetime


class SightingSummaryOut(BaseModel):
    id: int
    observer_id: int
    observer_name: str
    species_id: int | None
    species_slug: str | None
    is_unknown: bool
    common_name: str
    scientific_name: str | None
    category: str
    photo_path: str
    latitude: float
    longitude: float
    location_blur_radius_m: int
    location_hidden: bool
    location_name: str | None
    observed_at: date
    notes: str | None
    status: str
    verifier_note: str | None
    verified_at: datetime | None
    is_demo: bool
    suggestion_count: int
    created_at: datetime


class SightingDetailOut(SightingSummaryOut):
    submitted_common_name: str
    submitted_scientific_name: str | None
    submitted_category: str
    verifier_name: str | None
    suggestions: list[IdSuggestionOut] = []
    logs: list[VerificationLogOut] = []


class VerifierApproveRequest(BaseModel):
    note: str | None = Field(default=None, max_length=1000)
    mark_sensitive: bool | None = None
    mark_species_sensitive: bool = False


class VerifierCorrectRequest(BaseModel):
    common_name: str = Field(min_length=2, max_length=160)
    scientific_name: str | None = Field(default=None, max_length=200)
    category: str = Field(default="plant", max_length=40)
    note: str | None = Field(default=None, max_length=1000)
    mark_sensitive: bool | None = None
    mark_species_sensitive: bool = False

    @field_validator("common_name")
    @classmethod
    def clean_common(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Common name must be at least 2 characters.")
        return cleaned

    @field_validator("scientific_name", "note")
    @classmethod
    def clean_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("category")
    @classmethod
    def clean_category(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if cleaned not in VALID_CATEGORIES:
            raise ValueError(f"Category must be one of: {', '.join(VALID_CATEGORIES)}")
        return cleaned


class VerifierRejectRequest(BaseModel):
    note: str = Field(min_length=3, max_length=1000)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Please provide a rejection reason.")
        return cleaned


class VerifierSensitivityRequest(BaseModel):
    is_sensitive: bool
    apply_to_species: bool = False
    note: str | None = Field(default=None, max_length=1000)


class SpeciesMonthlyCount(BaseModel):
    month: str
    count: int


class SpeciesSummaryOut(BaseModel):
    id: int
    slug: str
    common_name: str
    scientific_name: str | None
    category: str
    conservation_status: str | None
    is_sensitive: bool
    description: str | None
    habitat_notes: str | None
    is_demo: bool
    sighting_count: int
    verified_count: int
    latest_observed_at: date | None
    cover_photo_path: str | None


class SpeciesDetailOut(SpeciesSummaryOut):
    first_observed_at: date | None
    observer_count: int
    sightings: list[SightingSummaryOut]
    monthly_counts: list[SpeciesMonthlyCount]


class DashboardSummaryOut(BaseModel):
    total_sightings: int
    verified_count: int
    corrected_count: int
    pending_count: int
    needs_id_count: int
    sensitive_sightings_count: int
    distinct_species_count: int
    observer_count: int
    demo_sightings_count: int


class MonthlyTrendPoint(BaseModel):
    month: str
    total: int
    verified: int
    pending: int
    needs_id: int
    by_category: dict[str, int]


class CategoryCountOut(BaseModel):
    category: str
    count: int


class TopSpeciesOut(BaseModel):
    slug: str | None
    common_name: str
    scientific_name: str | None
    category: str
    is_sensitive: bool
    is_demo: bool
    count: int


class DashboardAnalyticsOut(BaseModel):
    summary: DashboardSummaryOut
    monthly_trends: list[MonthlyTrendPoint]
    category_breakdown: list[CategoryCountOut]
    top_species: list[TopSpeciesOut]
