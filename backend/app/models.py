from datetime import date, datetime
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('student', 'verifier')", name="ck_users_role"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="student")
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    sightings: Mapped[list["Sighting"]] = relationship(
        "Sighting",
        foreign_keys="Sighting.observer_id",
        back_populates="observer",
    )
    verified_sightings: Mapped[list["Sighting"]] = relationship(
        "Sighting",
        foreign_keys="Sighting.verified_by",
        back_populates="verifier",
    )
    suggestions: Mapped[list["IdSuggestion"]] = relationship(
        "IdSuggestion",
        foreign_keys="IdSuggestion.suggested_by",
        back_populates="suggester",
    )


class Species(Base):
    __tablename__ = "species"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(160), unique=True, nullable=False, index=True)
    common_name: Mapped[str] = mapped_column(String(160), nullable=False)
    scientific_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    category: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    conservation_status: Mapped[str | None] = mapped_column(String(60), nullable=True)
    is_sensitive: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    habitat_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    sightings: Mapped[list["Sighting"]] = relationship(
        "Sighting",
        back_populates="species",
    )


class Sighting(Base):
    __tablename__ = "sightings"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'needs_id', 'verified', 'corrected', 'rejected')",
            name="ck_sightings_status",
        ),
        Index("idx_sightings_observed_at", "observed_at"),
        Index("idx_sightings_status", "status"),
        Index("idx_sightings_category", "category"),
        Index("idx_sightings_species_id", "species_id"),
        Index("idx_sightings_observer_id", "observer_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    observer_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    species_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("species.id", ondelete="SET NULL"), nullable=True
    )
    is_unknown: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    common_name: Mapped[str] = mapped_column(String(160), nullable=False)
    scientific_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    category: Mapped[str] = mapped_column(String(40), nullable=False)
    submitted_common_name: Mapped[str] = mapped_column(String(160), nullable=False)
    submitted_scientific_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    submitted_category: Mapped[str] = mapped_column(String(40), nullable=False)
    photo_path: Mapped[str] = mapped_column(String(500), nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    public_latitude: Mapped[float] = mapped_column(Float, nullable=False)
    public_longitude: Mapped[float] = mapped_column(Float, nullable=False)
    location_blur_radius_m: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    location_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    observed_at: Mapped[date] = mapped_column(Date, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_sensitive: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    verified_by: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    verifier_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    observer: Mapped["User"] = relationship(
        "User", foreign_keys=[observer_id], back_populates="sightings"
    )
    verifier: Mapped["User | None"] = relationship(
        "User", foreign_keys=[verified_by], back_populates="verified_sightings"
    )
    species: Mapped["Species | None"] = relationship(
        "Species", back_populates="sightings"
    )
    suggestions: Mapped[list["IdSuggestion"]] = relationship(
        "IdSuggestion", back_populates="sighting", cascade="all, delete-orphan"
    )
    logs: Mapped[list["VerificationLog"]] = relationship(
        "VerificationLog", back_populates="sighting", cascade="all, delete-orphan"
    )


class IdSuggestion(Base):
    __tablename__ = "id_suggestions"
    __table_args__ = (
        CheckConstraint(
            "status IN ('open', 'accepted', 'declined')",
            name="ck_id_suggestions_status",
        ),
        Index("idx_id_suggestions_sighting_id", "sighting_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    sighting_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("sightings.id", ondelete="CASCADE"), nullable=False
    )
    suggested_by: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    suggested_common_name: Mapped[str] = mapped_column(String(160), nullable=False)
    suggested_scientific_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    suggested_category: Mapped[str] = mapped_column(String(40), nullable=False)
    rationale: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="open")
    reviewed_by: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    sighting: Mapped["Sighting"] = relationship("Sighting", back_populates="suggestions")
    suggester: Mapped["User"] = relationship(
        "User", foreign_keys=[suggested_by], back_populates="suggestions"
    )
    reviewer: Mapped["User | None"] = relationship("User", foreign_keys=[reviewed_by])


class VerificationLog(Base):
    __tablename__ = "verification_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    sighting_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("sightings.id", ondelete="CASCADE"), nullable=False, index=True
    )
    actor_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    action: Mapped[str] = mapped_column(String(30), nullable=False)
    previous_values: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    new_values: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    sighting: Mapped["Sighting"] = relationship("Sighting", back_populates="logs")
    actor: Mapped["User | None"] = relationship("User", foreign_keys=[actor_id])


class UploadedPhoto(Base):
    __tablename__ = "uploaded_photos"

    filename: Mapped[str] = mapped_column(String(255), primary_key=True)
    content_type: Mapped[str] = mapped_column(String(80), nullable=False, default="image/jpeg")
    data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
