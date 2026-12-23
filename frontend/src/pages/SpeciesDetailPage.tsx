import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Calendar, EyeOff, Leaf, ShieldAlert, Users } from "lucide-react";
import { Circle, MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import { apiFetch, ApiError } from "../api/client";
import { DemoBadge } from "../components/DemoBadge";
import { createPinIcon } from "../components/mapIcons";
import { SightingCard } from "../components/SightingCard";
import { CategoryBadge, SensitiveBadge } from "../components/StatusBadge";
import type { SpeciesDetail } from "../types";

export function SpeciesDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [species, setSpecies] = useState<SpeciesDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    apiFetch<SpeciesDetail>(`/api/species/${slug}`)
      .then(setSpecies)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load species page."))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="card">
        <p className="muted">Loading species page...</p>
      </div>
    );
  }

  if (!species) {
    return (
      <div className="card stack-md">
        <p className="alert alert-error">{error || "Species not found."}</p>
        <Link to="/species" className="btn btn-secondary btn-sm">
          Back to Species Atlas
        </Link>
      </div>
    );
  }

  const mapCenter: [number, number] =
    species.sightings.length > 0
      ? [species.sightings[0].latitude, species.sightings[0].longitude]
      : [37.4275, -122.1697];
  const maxMonthly = Math.max(...species.monthly_counts.map((m) => m.count), 1);

  return (
    <div className="stack-lg">
      <div className="action-row">
        <Link to="/species" className="btn btn-secondary btn-sm">
          <ArrowLeft size={15} />
          All Species
        </Link>
        <Link to="/map" className="btn btn-secondary btn-sm">
          Open Campus Map
        </Link>
      </div>

      <section className="hero-card">
        <div className="badge-row">
          <CategoryBadge category={species.category} />
          {species.conservation_status && (
            <span className="badge badge-pending">{species.conservation_status}</span>
          )}
          {species.is_sensitive && <SensitiveBadge />}
          {species.is_demo && <DemoBadge label="DEMO / FAKE SPECIES" />}
        </div>

        <h1>{species.common_name}</h1>
        {species.scientific_name && (
          <p className="scientific-name large">{species.scientific_name}</p>
        )}

        {species.is_sensitive && (
          <div className="alert alert-warn" role="status">
            <strong className="title-with-icon">
              <EyeOff size={16} />
              Protected Sensitive Species
            </strong>
            <p className="small-text" style={{ margin: "0.25rem 0 0" }}>
              Exact sighting coordinates for this species are masked across maps, detail pages, and CSV exports to prevent disturbance or poaching.
            </p>
          </div>
        )}

        {species.description && <p className="hero-subtitle">{species.description}</p>}
        {species.habitat_notes && (
          <p className="small-text muted">
            <strong>Campus habitat notes:</strong> {species.habitat_notes}
          </p>
        )}
      </section>

      <section className="stats-grid">
        <article className="stat-card">
          <div className="stat-label">
            <Leaf size={15} /> Total Sightings
          </div>
          <strong className="stat-value">{species.sighting_count}</strong>
        </article>
        <article className="stat-card">
          <div className="stat-label">
            <ShieldAlert size={15} /> Verified / Corrected
          </div>
          <strong className="stat-value">{species.verified_count}</strong>
        </article>
        <article className="stat-card">
          <div className="stat-label">
            <Users size={15} /> Observers
          </div>
          <strong className="stat-value">{species.observer_count}</strong>
        </article>
        <article className="stat-card">
          <div className="stat-label">
            <Calendar size={15} /> Latest Seen
          </div>
          <strong className="stat-value" style={{ fontSize: "1.2rem" }}>
            {species.latest_observed_at ?? "—"}
          </strong>
        </article>
      </section>

      <div className="page-grid two-col-desktop">
        <section className="card stack-sm">
          <div className="card-header-inline">
            <h2>Campus Distribution Map</h2>
            {species.is_sensitive && (
              <span className="small-text muted">300 m masked conservation zones</span>
            )}
          </div>
          <div className="leaflet-frame detail-map-height">
            <MapContainer
              center={mapCenter}
              zoom={15}
              scrollWheelZoom={false}
              style={{ height: "100%", width: "100%" }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {species.sightings.map((item) =>
                item.location_hidden ? (
                  <Circle
                    key={`sp-zone-${item.id}`}
                    center={[item.latitude, item.longitude]}
                    radius={item.location_blur_radius_m || 300}
                    pathOptions={{
                      color: "#b91c1c",
                      fillColor: "#ef4444",
                      fillOpacity: 0.2,
                      dashArray: "6 6",
                      weight: 2,
                    }}
                  >
                    <Popup>
                      <strong>{item.common_name}</strong>
                      <div className="small-text">Protected 300 m zone ({item.observed_at})</div>
                      <Link to={`/sightings/${item.id}`} className="inline-link small-text">
                        View Sighting #{item.id}
                      </Link>
                    </Popup>
                  </Circle>
                ) : (
                  <Marker
                    key={`sp-pin-${item.id}`}
                    position={[item.latitude, item.longitude]}
                    icon={createPinIcon({ status: item.status })}
                  >
                    <Popup>
                      <strong>{item.common_name}</strong>
                      <div className="small-text">{item.observed_at}</div>
                      <Link to={`/sightings/${item.id}`} className="inline-link small-text">
                        View Sighting #{item.id}
                      </Link>
                    </Popup>
                  </Marker>
                )
              )}
            </MapContainer>
          </div>
        </section>

        <section className="card stack-sm">
          <h2>Monthly Observation History</h2>
          {species.monthly_counts.length === 0 ? (
            <p className="muted">No observations recorded yet.</p>
          ) : (
            <div className="mini-bars">
              {species.monthly_counts.map((mc) => (
                <div key={mc.month} className="mini-bar-row">
                  <span className="mini-bar-label">{mc.month}</span>
                  <div className="mini-bar-track">
                    <div
                      className="mini-bar-fill"
                      style={{ width: `${Math.max(12, Math.round((mc.count / maxMonthly) * 100))}%` }}
                    />
                  </div>
                  <strong className="mini-bar-count">{mc.count}</strong>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {species.sightings.length > 0 && (
        <section className="card stack-md">
          <h2>Field Photo Gallery</h2>
          <div className="gallery-grid">
            {species.sightings.map((item) => (
              <Link key={`gal-${item.id}`} to={`/sightings/${item.id}`} className="gallery-item">
                <img src={item.photo_path} alt={item.common_name} />
                <span className="small-text muted">{item.observed_at}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="stack-md">
        <h2>All Sightings of {species.common_name} ({species.sightings.length})</h2>
        <div className="sighting-grid">
          {species.sightings.map((item) => (
            <SightingCard key={item.id} sighting={item} />
          ))}
        </div>
      </section>
    </div>
  );
}
