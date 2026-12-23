from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from PIL import Image, ImageDraw
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.geo_privacy import compute_public_coordinates, slugify_name
from app.models import IdSuggestion, Sighting, Species, User, VerificationLog
from app.security import hash_password


DEMO_ACCOUNTS: list[dict[str, str]] = [
    {
        "label": "Demo Student (Fake)",
        "name": "Maya Lin [DEMO]",
        "email": "demo.student@campus.example",
        "password": "DemoStudent123!",
        "role": "student",
        "note": "Clearly labelled fake student account for logging sightings and suggesting IDs.",
    },
    {
        "label": "Demo Peer Student (Fake)",
        "name": "Liam Patel [DEMO]",
        "email": "demo.peer@campus.example",
        "password": "DemoStudent123!",
        "role": "student",
        "note": "Second fake student account for testing Unknown ID suggestions across users.",
    },
    {
        "label": "Demo Verifier (Fake)",
        "name": "Dr. Elena Vance [DEMO]",
        "email": "demo.verifier@campus.example",
        "password": "DemoVerifier123!",
        "role": "verifier",
        "note": "Clearly labelled fake verifier account for approving, correcting, and protecting sightings.",
    },
]


CATEGORY_PALETTES: dict[str, tuple[tuple[int, int, int], tuple[int, int, int], tuple[int, int, int]]] = {
    "plant": ((225, 244, 232), (34, 112, 71), (181, 224, 196)),
    "bird": ((226, 240, 250), (33, 98, 156), (183, 214, 240)),
    "insect": ((253, 243, 220), (168, 102, 16), (242, 214, 154)),
    "mammal": ((247, 235, 226), (138, 72, 34), (229, 198, 175)),
    "reptile": ((230, 245, 224), (62, 118, 42), (190, 224, 177)),
    "fungi": ((248, 232, 236), (156, 44, 72), (235, 189, 200)),
    "unknown": ((238, 238, 245), (84, 74, 145), (206, 204, 228)),
}


def _generate_demo_card(
    filename: str,
    title: str,
    subtitle: str,
    category: str,
    sensitive: bool = False,
) -> str:
    demo_dir = settings.upload_path / "demo"
    demo_dir.mkdir(parents=True, exist_ok=True)
    target = demo_dir / filename
    if not target.exists():
        bg, fg, accent = CATEGORY_PALETTES.get(category, CATEGORY_PALETTES["unknown"])
        img = Image.new("RGB", (800, 520), color=bg)
        draw = ImageDraw.Draw(img)

        # Decorative botanical/field journal shapes
        draw.ellipse((470, 70, 750, 350), fill=accent)
        draw.ellipse((530, 130, 690, 290), fill=bg)
        draw.ellipse((560, 160, 660, 260), fill=fg)

        # Top DEMO/FAKE warning stripe
        stripe_color = (166, 38, 57) if sensitive else fg
        draw.rectangle((0, 0, 800, 54), fill=stripe_color)
        draw.text(
            (28, 18),
            "DEMO / FAKE SAMPLE PHOTO — ILLUSTRATIVE RECORD ONLY",
            fill=(255, 255, 255),
        )

        # Content card block
        draw.rounded_rectangle((36, 92, 460, 440), radius=18, fill=(255, 255, 255))
        draw.text((62, 130), f"CATEGORY: {category.upper()}", fill=fg)
        draw.text((62, 178), title[:36], fill=(24, 34, 28))
        if len(title) > 36:
            draw.text((62, 202), title[36:72], fill=(24, 34, 28))
        draw.text((62, 246), subtitle[:44], fill=(92, 108, 98))
        draw.text((62, 310), "Campus Biodiversity Log", fill=fg)
        draw.text((62, 336), "Fictional campus coordinates", fill=(110, 118, 112))
        if sensitive:
            draw.rounded_rectangle((62, 376, 330, 412), radius=8, fill=(253, 232, 236))
            draw.text((76, 388), "SENSITIVE — EXACT LOC HIDDEN", fill=(166, 38, 57))
        else:
            draw.rounded_rectangle((62, 376, 260, 412), radius=8, fill=bg)
            draw.text((76, 388), "DEMO / FAKE RECORD", fill=fg)

        img.save(target, format="PNG")
    return f"/uploads/demo/{filename}"


def seed_demo_data(db: Session) -> dict[str, int]:
    """Idempotently populate clearly labelled fake/demo users, species, and sightings."""
    users_by_email: dict[str, User] = {}
    for spec in DEMO_ACCOUNTS:
        user = db.scalar(select(User).where(User.email == spec["email"]))
        if user is None:
            user = User(
                name=spec["name"],
                email=spec["email"],
                password_hash=hash_password(spec["password"]),
                role=spec["role"],
                is_demo=True,
            )
            db.add(user)
            db.flush()
        users_by_email[spec["email"]] = user

    species_specs = [
        {
            "common_name": "Crimson Campus Orchid [DEMO]",
            "scientific_name": "Epipactis campus-fictilis",
            "category": "plant",
            "conservation_status": "Endangered (Demo)",
            "is_sensitive": True,
            "description": "[DEMO / FAKE DATA] Rare terrestrial orchid simulated to demonstrate sensitive species location masking.",
            "habitat_notes": "Shaded damp woodland edge near fictional campus creek.",
        },
        {
            "common_name": "Silver-tufted Screech Owl [DEMO]",
            "scientific_name": "Megascops fictionalis",
            "category": "bird",
            "conservation_status": "Vulnerable (Demo)",
            "is_sensitive": True,
            "description": "[DEMO / FAKE DATA] Nocturnal cavity-nesting owl simulated with masked nesting coordinates.",
            "habitat_notes": "Old-growth hollow oaks in fictional quiet reserve.",
        },
        {
            "common_name": "Oakridge Monarch Butterfly [DEMO]",
            "scientific_name": "Danaus plexippus",
            "category": "insect",
            "conservation_status": "Near Threatened (Demo)",
            "is_sensitive": False,
            "description": "[DEMO / FAKE DATA] Pollinator recorded around campus milkweed patches.",
            "habitat_notes": "Sunny pollinator garden beds and meadow paths.",
        },
        {
            "common_name": "Golden Ginkgo [DEMO]",
            "scientific_name": "Ginkgo biloba",
            "category": "plant",
            "conservation_status": "Least Concern (Demo)",
            "is_sensitive": False,
            "description": "[DEMO / FAKE DATA] Ornamental deciduous campus tree with distinctive fan-shaped leaves.",
            "habitat_notes": "Central quad walkway and science courtyard.",
        },
        {
            "common_name": "Meadow Red Fox [DEMO]",
            "scientific_name": "Vulpes vulpes",
            "category": "mammal",
            "conservation_status": "Least Concern (Demo)",
            "is_sensitive": False,
            "description": "[DEMO / FAKE DATA] Crepuscular campus mammal occasionally spotted near the athletic perimeter.",
            "habitat_notes": "Grassy hedgerows and dusk lawn margins.",
        },
        {
            "common_name": "Sunlit Pond Terrapin [DEMO]",
            "scientific_name": "Chrysemys picta",
            "category": "reptile",
            "conservation_status": "Least Concern (Demo)",
            "is_sensitive": False,
            "description": "[DEMO / FAKE DATA] Basking freshwater turtle frequently observed on campus pond logs.",
            "habitat_notes": "South reflection pond shoreline and sunny rocks.",
        },
        {
            "common_name": "Scarlet Cup Mushroom [DEMO]",
            "scientific_name": "Sarcoscypha coccinea",
            "category": "fungi",
            "conservation_status": "Least Concern (Demo)",
            "is_sensitive": False,
            "description": "[DEMO / FAKE DATA] Bright crimson saprotrophic fungus on damp fallen branches.",
            "habitat_notes": "Moist shaded leaf litter under campus maples.",
        },
    ]

    species_by_name: dict[str, Species] = {}
    for sp_data in species_specs:
        slug = slugify_name(sp_data["common_name"])
        sp = db.scalar(select(Species).where(Species.slug == slug))
        if sp is None:
            sp = Species(
                slug=slug,
                common_name=sp_data["common_name"],
                scientific_name=sp_data["scientific_name"],
                category=sp_data["category"],
                conservation_status=sp_data["conservation_status"],
                is_sensitive=sp_data["is_sensitive"],
                description=sp_data["description"],
                habitat_notes=sp_data["habitat_notes"],
                is_demo=True,
            )
            db.add(sp)
            db.flush()
        species_by_name[sp_data["common_name"]] = sp

    existing_demo_sightings = db.scalar(
        select(func.count(Sighting.id)).where(Sighting.is_demo.is_(True))
    )
    if existing_demo_sightings and existing_demo_sightings > 0:
        db.commit()
        return {
            "users": db.scalar(select(func.count(User.id))) or 0,
            "species": db.scalar(select(func.count(Species.id))) or 0,
            "sightings": db.scalar(select(func.count(Sighting.id))) or 0,
        }

    student1 = users_by_email["demo.student@campus.example"]
    student2 = users_by_email["demo.peer@campus.example"]
    verifier = users_by_email["demo.verifier@campus.example"]

    base_lat = settings.campus_center_lat
    base_lng = settings.campus_center_lng
    today = date.today()

    def rel_date(days_ago: int) -> date:
        return today - timedelta(days=days_ago)

    sighting_specs = [
        {
            "key": "ginkgo_1",
            "observer": student1,
            "species_name": "Golden Ginkgo [DEMO]",
            "is_unknown": False,
            "common_name": "Golden Ginkgo [DEMO]",
            "scientific_name": "Ginkgo biloba",
            "category": "plant",
            "dlat": 0.0012,
            "dlng": -0.0015,
            "location_name": "Main Quad Walkway (Demo)",
            "observed_at": rel_date(195),
            "notes": "[DEMO / FAKE] Young ginkgo sapling showing bright green fan leaves.",
            "is_sensitive": False,
            "status": "verified",
            "card": ("demo_ginkgo_1.png", "Golden Ginkgo [DEMO]", "Ginkgo biloba", "plant", False),
        },
        {
            "key": "terrapin_1",
            "observer": student2,
            "species_name": "Sunlit Pond Terrapin [DEMO]",
            "is_unknown": False,
            "common_name": "Sunlit Pond Terrapin [DEMO]",
            "scientific_name": "Chrysemys picta",
            "category": "reptile",
            "dlat": -0.0021,
            "dlng": 0.0018,
            "location_name": "Reflection Pond East Bank (Demo)",
            "observed_at": rel_date(175),
            "notes": "[DEMO / FAKE] Two terrapins basking on a submerged willow log.",
            "is_sensitive": False,
            "status": "verified",
            "card": ("demo_terrapin_1.png", "Sunlit Pond Terrapin [DEMO]", "Chrysemys picta", "reptile", False),
        },
        {
            "key": "monarch_1",
            "observer": student1,
            "species_name": "Oakridge Monarch Butterfly [DEMO]",
            "is_unknown": False,
            "common_name": "Oakridge Monarch Butterfly [DEMO]",
            "scientific_name": "Danaus plexippus",
            "category": "insect",
            "dlat": 0.0024,
            "dlng": 0.0022,
            "location_name": "Pollinator Garden Bed 3 (Demo)",
            "observed_at": rel_date(148),
            "notes": "[DEMO / FAKE] Feeding on butterfly weed nectar for ~5 minutes.",
            "is_sensitive": False,
            "status": "verified",
            "card": ("demo_monarch_1.png", "Oakridge Monarch Butterfly [DEMO]", "Danaus plexippus", "insect", False),
        },
        {
            "key": "fox_1",
            "observer": student2,
            "species_name": "Meadow Red Fox [DEMO]",
            "is_unknown": False,
            "common_name": "Meadow Red Fox [DEMO]",
            "scientific_name": "Vulpes vulpes",
            "category": "mammal",
            "dlat": -0.0028,
            "dlng": -0.0024,
            "location_name": "West Meadow Hedgerow (Demo)",
            "observed_at": rel_date(125),
            "notes": "[DEMO / FAKE] Observed trotting along hedgerow at dusk.",
            "is_sensitive": False,
            "status": "verified",
            "card": ("demo_fox_1.png", "Meadow Red Fox [DEMO]", "Vulpes vulpes", "mammal", False),
        },
        {
            "key": "orchid_1",
            "observer": student1,
            "species_name": "Crimson Campus Orchid [DEMO]",
            "is_unknown": False,
            "common_name": "Crimson Campus Orchid [DEMO]",
            "scientific_name": "Epipactis campus-fictilis",
            "category": "plant",
            "dlat": 0.0031,
            "dlng": -0.0033,
            "location_name": "Secret Creek Ravine Marker 4 (Demo)",
            "observed_at": rel_date(112),
            "notes": "[DEMO / FAKE] Sensitive flowering stem photographed from existing trail.",
            "is_sensitive": True,
            "status": "verified",
            "card": ("demo_orchid_1.png", "Crimson Campus Orchid [DEMO]", "Epipactis campus-fictilis", "plant", True),
        },
        {
            "key": "fungi_1",
            "observer": student1,
            "species_name": "Scarlet Cup Mushroom [DEMO]",
            "is_unknown": False,
            "common_name": "Scarlet Cup Mushroom [DEMO]",
            "scientific_name": "Sarcoscypha coccinea",
            "category": "fungi",
            "dlat": 0.0008,
            "dlng": -0.0029,
            "location_name": "North Maple Grove (Demo)",
            "observed_at": rel_date(92),
            "notes": "[DEMO / FAKE] Cluster of 4 bright red cups on decaying twig.",
            "is_sensitive": False,
            "status": "verified",
            "card": ("demo_fungi_1.png", "Scarlet Cup Mushroom [DEMO]", "Sarcoscypha coccinea", "fungi", False),
        },
        {
            "key": "owl_1",
            "observer": student2,
            "species_name": "Silver-tufted Screech Owl [DEMO]",
            "is_unknown": False,
            "common_name": "Silver-tufted Screech Owl [DEMO]",
            "scientific_name": "Megascops fictionalis",
            "category": "bird",
            "dlat": -0.0014,
            "dlng": 0.0036,
            "location_name": "Old Hollow Oak 12 (Demo)",
            "observed_at": rel_date(78),
            "notes": "[DEMO / FAKE] Sensitive roosting pair observed with binoculars.",
            "is_sensitive": True,
            "status": "verified",
            "card": ("demo_owl_1.png", "Silver-tufted Screech Owl [DEMO]", "Megascops fictionalis", "bird", True),
        },
        {
            "key": "monarch_2",
            "observer": student2,
            "species_name": "Oakridge Monarch Butterfly [DEMO]",
            "is_unknown": False,
            "common_name": "Oakridge Monarch Butterfly [DEMO]",
            "scientific_name": "Danaus plexippus",
            "category": "insect",
            "dlat": 0.0019,
            "dlng": 0.0014,
            "location_name": "Science Courtyard Planters (Demo)",
            "observed_at": rel_date(64),
            "notes": "[DEMO / FAKE] Fresh wings, perched on lavender spikes.",
            "is_sensitive": False,
            "status": "verified",
            "card": ("demo_monarch_2.png", "Oakridge Monarch Butterfly [DEMO]", "Danaus plexippus", "insect", False),
        },
        {
            "key": "corrected_1",
            "observer": student1,
            "species_name": "Golden Ginkgo [DEMO]",
            "is_unknown": False,
            "common_name": "Golden Ginkgo [DEMO]",
            "scientific_name": "Ginkgo biloba",
            "category": "plant",
            "submitted_common_name": "Yellow Fan Maple [DEMO]",
            "submitted_scientific_name": "Acer palmatum",
            "submitted_category": "plant",
            "dlat": 0.0005,
            "dlng": 0.0007,
            "location_name": "Library Lawn South (Demo)",
            "observed_at": rel_date(49),
            "notes": "[DEMO / FAKE] Originally logged as a maple; corrected by verifier due to dichotomous venation.",
            "is_sensitive": False,
            "status": "corrected",
            "verifier_note": "[DEMO] Corrected from Yellow Fan Maple to Golden Ginkgo based on fan-shaped leaf venation.",
            "card": ("demo_corrected_1.png", "Golden Ginkgo [DEMO]", "Corrected from maple", "plant", False),
        },
        {
            "key": "terrapin_2",
            "observer": student1,
            "species_name": "Sunlit Pond Terrapin [DEMO]",
            "is_unknown": False,
            "common_name": "Sunlit Pond Terrapin [DEMO]",
            "scientific_name": "Chrysemys picta",
            "category": "reptile",
            "dlat": -0.0018,
            "dlng": 0.0021,
            "location_name": "Reflection Pond Footbridge (Demo)",
            "observed_at": rel_date(38),
            "notes": "[DEMO / FAKE] Juvenile terrapin swimming near lily pads.",
            "is_sensitive": False,
            "status": "verified",
            "card": ("demo_terrapin_2.png", "Sunlit Pond Terrapin [DEMO]", "Chrysemys picta", "reptile", False),
        },
        {
            "key": "fungi_2",
            "observer": student2,
            "species_name": "Scarlet Cup Mushroom [DEMO]",
            "is_unknown": False,
            "common_name": "Scarlet Cup Mushroom [DEMO]",
            "scientific_name": "Sarcoscypha coccinea",
            "category": "fungi",
            "dlat": 0.0015,
            "dlng": -0.0021,
            "location_name": "Botanical Trail Mile 0.2 (Demo)",
            "observed_at": rel_date(24),
            "notes": "[DEMO / FAKE] Fresh fruiting bodies after overnight rain.",
            "is_sensitive": False,
            "status": "verified",
            "card": ("demo_fungi_2.png", "Scarlet Cup Mushroom [DEMO]", "Sarcoscypha coccinea", "fungi", False),
        },
        {
            "key": "orchid_2",
            "observer": student2,
            "species_name": "Crimson Campus Orchid [DEMO]",
            "is_unknown": False,
            "common_name": "Crimson Campus Orchid [DEMO]",
            "scientific_name": "Epipactis campus-fictilis",
            "category": "plant",
            "dlat": 0.0029,
            "dlng": -0.0031,
            "location_name": "Ravine Ridge Marker 7 (Demo)",
            "observed_at": rel_date(16),
            "notes": "[DEMO / FAKE] Second patch of sensitive orchid spotted along ridge.",
            "is_sensitive": True,
            "status": "verified",
            "card": ("demo_orchid_2.png", "Crimson Campus Orchid [DEMO]", "Epipactis campus-fictilis", "plant", True),
        },
        {
            "key": "pending_fox",
            "observer": student1,
            "species_name": "Meadow Red Fox [DEMO]",
            "is_unknown": False,
            "common_name": "Meadow Red Fox [DEMO]",
            "scientific_name": "Vulpes vulpes",
            "category": "mammal",
            "dlat": -0.0022,
            "dlng": -0.0019,
            "location_name": "South Athletic Field Edge (Demo)",
            "observed_at": rel_date(9),
            "notes": "[DEMO / FAKE] Pending verifier confirmation — spotted near compost enclosure.",
            "is_sensitive": False,
            "status": "pending",
            "card": ("demo_pending_fox.png", "Meadow Red Fox [DEMO]", "Pending verifier review", "mammal", False),
        },
        {
            "key": "unknown_1",
            "observer": student1,
            "species_name": None,
            "is_unknown": True,
            "common_name": "Unknown",
            "scientific_name": None,
            "category": "insect",
            "dlat": 0.0011,
            "dlng": 0.0027,
            "location_name": "Greenhouse Apron (Demo)",
            "observed_at": rel_date(6),
            "notes": "[DEMO / FAKE] Unknown orange-and-black pollinator on milkweed; looking for ID confirmation.",
            "is_sensitive": False,
            "status": "needs_id",
            "card": ("demo_unknown_1.png", "Unknown Sighting #1 [DEMO]", "Awaiting community ID", "unknown", False),
        },
        {
            "key": "unknown_2",
            "observer": student2,
            "species_name": None,
            "is_unknown": True,
            "common_name": "Unknown",
            "scientific_name": None,
            "category": "fungi",
            "dlat": -0.0007,
            "dlng": -0.0011,
            "location_name": "Engineering Courtyard Mulch (Demo)",
            "observed_at": rel_date(3),
            "notes": "[DEMO / FAKE] Unknown bright red cup-shaped fungus growing on damp woodchips.",
            "is_sensitive": False,
            "status": "needs_id",
            "card": ("demo_unknown_2.png", "Unknown Sighting #2 [DEMO]", "Open for ID suggestions", "unknown", False),
        },
        {
            "key": "unknown_3",
            "observer": student1,
            "species_name": None,
            "is_unknown": True,
            "common_name": "Unknown",
            "scientific_name": None,
            "category": "bird",
            "dlat": -0.0016,
            "dlng": 0.0031,
            "location_name": "East Oak Grove (Demo)",
            "observed_at": rel_date(1),
            "notes": "[DEMO / FAKE] Unknown small gray owl heard calling at twilight in oak canopy.",
            "is_sensitive": True,
            "status": "needs_id",
            "card": ("demo_unknown_3.png", "Unknown Sighting #3 [DEMO]", "Sensitive zone • Needs ID", "unknown", True),
        },
    ]

    created_sightings: dict[str, Sighting] = {}
    now_utc = datetime.now(timezone.utc)
    for item in sighting_specs:
        species = species_by_name.get(item["species_name"]) if item["species_name"] else None
        effective_sensitive = bool(item["is_sensitive"] or (species and species.is_sensitive))
        raw_lat = base_lat + item["dlat"]
        raw_lng = base_lng + item["dlng"]
        pub_lat, pub_lng, blur_m = compute_public_coordinates(raw_lat, raw_lng, effective_sensitive)
        photo_url = _generate_demo_card(*item["card"])

        is_reviewed = item["status"] in ("verified", "corrected")
        sighting = Sighting(
            observer_id=item["observer"].id,
            species_id=species.id if species else None,
            is_unknown=item["is_unknown"],
            common_name=item["common_name"],
            scientific_name=item["scientific_name"],
            category=item["category"],
            submitted_common_name=item.get("submitted_common_name", item["common_name"]),
            submitted_scientific_name=item.get("submitted_scientific_name", item["scientific_name"]),
            submitted_category=item.get("submitted_category", item["category"]),
            photo_path=photo_url,
            latitude=raw_lat,
            longitude=raw_lng,
            public_latitude=pub_lat,
            public_longitude=pub_lng,
            location_blur_radius_m=blur_m,
            location_name=item["location_name"],
            observed_at=item["observed_at"],
            notes=item["notes"],
            is_sensitive=effective_sensitive,
            status=item["status"],
            verified_by=verifier.id if is_reviewed else None,
            verified_at=now_utc if is_reviewed else None,
            verifier_note=item.get("verifier_note"),
            is_demo=True,
        )
        db.add(sighting)
        db.flush()
        created_sightings[item["key"]] = sighting

    # Add audit log for the pre-corrected demo sighting
    corrected_sighting = created_sightings["corrected_1"]
    db.add(
        VerificationLog(
            sighting_id=corrected_sighting.id,
            actor_id=verifier.id,
            action="corrected",
            previous_values={
                "common_name": "Yellow Fan Maple [DEMO]",
                "scientific_name": "Acer palmatum",
                "category": "plant",
            },
            new_values={
                "common_name": "Golden Ginkgo [DEMO]",
                "scientific_name": "Ginkgo biloba",
                "category": "plant",
            },
            note=corrected_sighting.verifier_note,
        )
    )

    # Add community ID suggestions on Unknown sightings
    db.add_all(
        [
            IdSuggestion(
                sighting_id=created_sightings["unknown_1"].id,
                suggested_by=student2.id,
                suggested_common_name="Oakridge Monarch Butterfly [DEMO]",
                suggested_scientific_name="Danaus plexippus",
                suggested_category="insect",
                rationale="[DEMO] Distinct black wing veins and white margin spots visible on milkweed.",
                status="open",
            ),
            IdSuggestion(
                sighting_id=created_sightings["unknown_2"].id,
                suggested_by=student1.id,
                suggested_common_name="Scarlet Cup Mushroom [DEMO]",
                suggested_scientific_name="Sarcoscypha coccinea",
                suggested_category="fungi",
                rationale="[DEMO] Bright crimson cup interior growing on buried hardwood twigs.",
                status="open",
            ),
        ]
    )

    db.commit()
    return {
        "users": db.scalar(select(func.count(User.id))) or 0,
        "species": db.scalar(select(func.count(Species.id))) or 0,
        "sightings": db.scalar(select(func.count(Sighting.id))) or 0,
    }


def init_db_and_seed() -> dict[str, int]:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        return seed_demo_data(db)


if __name__ == "__main__":
    counts = init_db_and_seed()
    print(f"Database initialized & demo data seeded: {counts}")
