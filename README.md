# Campus Biodiversity Log

A mobile-friendly full-stack web application built with **React**, **FastAPI**, **PostgreSQL**, and **Leaflet (OpenStreetMap)**.

- **Live Interactive Demo (GitHub Pages)**: Served automatically via `.github/workflows/deploy-pages.yml` (`VITE_STATIC_DEMO=true`, persisting changes in browser `localStorage`).
- **Full-Stack Deployment (Docker / Render)**: Includes [`Dockerfile`](Dockerfile) and [`render.yaml`](render.yaml) to deploy React + FastAPI + PostgreSQL together.

## Features
- **Authentication & Roles**: Student registration/login (`student` role) and moderation accounts (`verifier` role).
- **Sighting Recording**: Mobile-first field log with photo upload (automatic EXIF/GPS stripping), common name, optional scientific name, category, interactive Leaflet + OpenStreetMap pin picker / browser GPS, date, and notes.
- **"Unknown" Entries & Community ID Suggestions**: Students can submit `"Unknown"` sightings (`needs_id`); peers and verifiers can suggest identifications with rationale.
- **Verifier Moderation Queue**: Verifiers can approve sightings, accept community ID suggestions, correct misidentifications (preserving original submission history and writing `verification_logs`), reject invalid uploads, or toggle sensitivity protection.
- **Sensitive Species Location Privacy**: Exact coordinates and exact location names are masked to a deterministic 300 m grid-snapped conservation zone across API responses, maps, species pages, and CSV exports for all users (including verifiers).
- **Interactive Species Map & Species Pages**: Filterable Leaflet + OpenStreetMap map with pinpoint markers and dashed 300 m sensitive zones, plus dedicated pages for every species (`/species/:slug`) with photo galleries, stats, and monthly observation history.
- **Monthly Trends Dashboard & CSV Export**: Visual monthly observation trends, category breakdown, top species table, and filtered CSV export (`is_demo` flagged, formula-injection safe).
- **Clearly Labelled Fake Demo Data**: Seeded demo accounts, species, and multi-month observations are explicitly marked with `DEMO / FAKE` badges and `is_demo = true`.

## Demo Credentials (Clearly Labelled Fake Data)
- **Demo Student**: `demo.student@campus.example` / `DemoStudent123!`
- **Demo Peer Student**: `demo.peer@campus.example` / `DemoStudent123!`
- **Demo Verifier**: `demo.verifier@campus.example` / `DemoVerifier123!`

## Local Run (Windows)
1. Copy `backend/.env.example` to `backend/.env` and configure `DATABASE_URL` for PostgreSQL.
2. Install dependencies:
   - Backend: `python -m venv backend/.venv && backend/.venv/Scripts/pip install -r backend/requirements.txt`
   - Frontend: `cd frontend && npm install`
3. Run `.\start-dev.ps1` in PowerShell (or run `uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload` and `npm run dev`).
4. Open `http://127.0.0.1:5173/`.
