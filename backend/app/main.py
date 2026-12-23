from contextlib import asynccontextmanager
import os
from pathlib import Path
import re
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import Sighting, Species, UploadedPhoto, User
from app.routers import auth, dashboard, sightings, species, verifier
from app.schemas import HealthResponse
from app.seed import init_db_and_seed


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    init_db_and_seed()
    yield


app = FastAPI(
    title="Campus Biodiversity Log API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

SAFE_FILENAME_RE = re.compile(r"^[A-Za-z0-9_.-]+$")


@app.get("/uploads/sightings/{filename}", include_in_schema=False)
def serve_uploaded_photo(filename: str, db: Annotated[Session, Depends(get_db)]):
    if not SAFE_FILENAME_RE.match(filename) or ".." in filename:
        raise HTTPException(status_code=400, detail="Invalid filename")
    photo = db.get(UploadedPhoto, filename)
    if photo is not None:
        return Response(
            content=photo.data,
            media_type=photo.content_type,
            headers={"Cache-Control": "public, max-age=31536000"},
        )
    disk_file = (settings.upload_path / "sightings" / filename).resolve()
    if disk_file.is_file() and disk_file.is_relative_to(settings.upload_path.resolve()):
        return FileResponse(disk_file)
    raise HTTPException(status_code=404, detail="Photo not found")


app.mount("/uploads", StaticFiles(directory=str(settings.upload_path)), name="uploads")
app.include_router(auth.router)
app.include_router(sightings.router)
app.include_router(verifier.router)
app.include_router(species.router)
app.include_router(dashboard.router)


@app.get("/api/health", response_model=HealthResponse, tags=["system"])
def health(db: Annotated[Session, Depends(get_db)]) -> HealthResponse:
    db.execute(text("SELECT 1"))
    counts = {
        "users": db.scalar(select(func.count(User.id))) or 0,
        "species": db.scalar(select(func.count(Species.id))) or 0,
        "sightings": db.scalar(select(func.count(Sighting.id))) or 0,
    }
    return HealthResponse(
        status="ok",
        database="connected",
        campus_name=settings.campus_name,
        campus_center_lat=settings.campus_center_lat,
        campus_center_lng=settings.campus_center_lng,
        counts=counts,
    )


if os.getenv("SERVE_SPA") == "true":
    _dist_dir = Path(os.getenv("STATIC_DIST_DIR", "../frontend/dist")).resolve()
    if _dist_dir.exists():
        _assets_dir = _dist_dir / "assets"
        if _assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(_assets_dir)), name="assets")
        _demo_dir = _dist_dir / "demo"
        if _demo_dir.exists():
            app.mount("/demo", StaticFiles(directory=str(_demo_dir)), name="demo")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            if full_path.startswith("api/") or full_path.startswith("uploads/"):
                raise HTTPException(status_code=404, detail="Not found")
            candidate = (_dist_dir / full_path).resolve()
            if full_path and candidate.is_file() and candidate.is_relative_to(_dist_dir):
                return FileResponse(candidate)
            return FileResponse(_dist_dir / "index.html")
