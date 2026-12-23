import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Database, EyeOff, HelpCircle, Leaf, PlusCircle, ShieldCheck, Users } from "lucide-react";
import { apiFetch } from "../api/client";
import { DemoBadge } from "../components/DemoBadge";
import { SightingCard } from "../components/SightingCard";
import { useAuth } from "../context/AuthContext";
import type { HealthResponse, SightingSummary } from "../types";

export function OverviewPage() {
  const { user } = useAuth();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [sightings, setSightings] = useState<SightingSummary[]>([]);
  const [feedFilter, setFeedFilter] = useState<"all" | "unknown">("all");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<HealthResponse>("/api/health")
      .then(setHealth)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to reach API"));

    apiFetch<SightingSummary[]>("/api/sightings?limit=24")
      .then(setSightings)
      .catch(() => {});
  }, []);

  const unknownSightings = sightings.filter((s) => s.is_unknown || s.status === "needs_id");
  const visibleFeed = feedFilter === "unknown" ? unknownSightings : sightings;

  return (
    <div className="stack-lg">
      <section className="hero-card">
        <div className="hero-top">
          <DemoBadge label="DEMO / FAKE DATA ACTIVE" />
          <span className="badge badge-ok">
            <Database size={13} />
            {health ? `PostgreSQL ${health.database}` : "Checking DB..."}
          </span>
        </div>
        <h1>Campus Biodiversity Log</h1>
        <p className="hero-subtitle">
          A mobile-friendly field journal where students record campus plants and wildlife, crowdsource IDs for{" "}
          <strong>Unknown</strong> entries, and collaborate with verifiers while protecting sensitive species locations.
        </p>

        <div className="action-row">
          <Link to="/log" className="btn btn-primary">
            <PlusCircle size={17} />
            Log a Sighting
          </Link>
          <Link to="/map" className="btn btn-secondary">
            Explore Species Map
          </Link>
          {!user ? (
            <Link to="/login" className="btn btn-secondary">
              Sign in or Try Fake Demo Account
            </Link>
          ) : (
            <div className="signed-banner">
              <span>
                Logged in as <strong>{user.name}</strong> ({user.role})
              </span>
              {user.is_demo && <DemoBadge label="FAKE DEMO USER" />}
            </div>
          )}
        </div>
      </section>

      {error && (
        <div className="alert alert-error" role="alert">
          Backend health check error: {error}
        </div>
      )}

      <section className="stats-grid">
        <article className="stat-card">
          <div className="stat-label">
            <Users size={16} />
            <span>Community Members</span>
          </div>
          <strong className="stat-value">{health?.counts.users ?? "—"}</strong>
          <small className="muted">Students &amp; Verifier (demo + test)</small>
        </article>

        <article className="stat-card">
          <div className="stat-label">
            <Leaf size={16} />
            <span>Cataloged Species</span>
          </div>
          <strong className="stat-value">{health?.counts.species ?? "—"}</strong>
          <small className="muted">Includes protected sensitive species</small>
        </article>

        <article className="stat-card">
          <div className="stat-label">
            <HelpCircle size={16} />
            <span>Unknown • Needs ID</span>
          </div>
          <strong className="stat-value">{unknownSightings.length}</strong>
          <small className="muted">Open for community ID suggestions</small>
        </article>

        <article className="stat-card">
          <div className="stat-label">
            <EyeOff size={16} />
            <span>Sensitive Privacy</span>
          </div>
          <strong className="stat-value">
            <ShieldCheck size={18} style={{ verticalAlign: "middle", marginRight: "0.25rem" }} />
            300 m Zone
          </strong>
          <small className="muted">Exact coords hidden &amp; EXIF stripped</small>
        </article>
      </section>

      <section className="stack-md">
        <div className="card-header-inline">
          <h2>Recent Campus Sightings ({visibleFeed.length})</h2>
          <div className="filter-pills">
            <button
              type="button"
              className={feedFilter === "all" ? "pill-btn active" : "pill-btn"}
              onClick={() => setFeedFilter("all")}
            >
              All ({sightings.length})
            </button>
            <button
              type="button"
              className={feedFilter === "unknown" ? "pill-btn active" : "pill-btn"}
              onClick={() => setFeedFilter("unknown")}
            >
              Unknown / Needs ID ({unknownSightings.length})
            </button>
          </div>
        </div>

        <div className="sighting-grid">
          {visibleFeed.map((item) => (
            <SightingCard key={item.id} sighting={item} />
          ))}
        </div>
      </section>
    </div>
  );
}
