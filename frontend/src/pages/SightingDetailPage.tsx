import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  EyeOff,
  HelpCircle,
  MapPin,
  MessageSquarePlus,
  ShieldAlert,
  User as UserIcon,
} from "lucide-react";
import { Circle, MapContainer, Marker, TileLayer } from "react-leaflet";
import { apiFetch, ApiError } from "../api/client";
import { DemoBadge } from "../components/DemoBadge";
import { createPinIcon } from "../components/mapIcons";
import { CategoryBadge, SensitiveBadge, StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { CATEGORY_OPTIONS, type Category, type SightingDetail } from "../types";

export function SightingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [sighting, setSighting] = useState<SightingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [suggestedCommon, setSuggestedCommon] = useState("");
  const [suggestedSci, setSuggestedSci] = useState("");
  const [suggestedCategory, setSuggestedCategory] = useState<Category>("other");
  const [rationale, setRationale] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [suggestMsg, setSuggestMsg] = useState<string | null>(null);

  const loadSighting = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<SightingDetail>(`/api/sightings/${id}`);
      setSighting(data);
      const validCat = CATEGORY_OPTIONS.some((c) => c.value === data.category)
        ? (data.category as Category)
        : "other";
      setSuggestedCategory(validCat);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load sighting.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadSighting();
  }, [loadSighting]);

  async function handleSuggestionSubmit(event: FormEvent) {
    event.preventDefault();
    if (!sighting) return;
    setSubmitting(true);
    setSuggestMsg(null);
    setError(null);
    try {
      await apiFetch(`/api/sightings/${sighting.id}/suggestions`, {
        method: "POST",
        body: JSON.stringify({
          suggested_common_name: suggestedCommon,
          suggested_scientific_name: suggestedSci || null,
          suggested_category: suggestedCategory,
          rationale: rationale || null,
        }),
      });
      setSuggestedCommon("");
      setSuggestedSci("");
      setRationale("");
      setSuggestMsg("ID suggestion posted for review.");
      await loadSighting();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to submit ID suggestion.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="card">
        <p className="muted">Loading sighting record...</p>
      </div>
    );
  }

  if (!sighting) {
    return (
      <div className="card stack-md">
        <p className="alert alert-error">{error || "Sighting not found."}</p>
        <Link to="/" className="btn btn-secondary btn-sm">
          Back to Overview
        </Link>
      </div>
    );
  }

  const markerIcon = createPinIcon({
    status: sighting.status,
    isUnknown: sighting.is_unknown,
  });

  return (
    <div className="stack-lg">
      <div className="action-row">
        <Link to="/" className="btn btn-secondary btn-sm">
          <ArrowLeft size={15} />
          Back to Feed
        </Link>
        {sighting.species_slug && (
          <Link to={`/species/${sighting.species_slug}`} className="btn btn-secondary btn-sm">
            View Species Page
          </Link>
        )}
        {user?.role === "verifier" && (
          <Link to="/verify" className="btn btn-primary btn-sm">
            Open Verifier Queue
          </Link>
        )}
      </div>

      <article className="card detail-layout">
        <div className="detail-photo-wrap">
          <img
            src={sighting.photo_path}
            alt={sighting.common_name}
            className="detail-photo"
          />
        </div>

        <div className="stack-md">
          <div className="badge-row">
            <StatusBadge status={sighting.status} />
            <CategoryBadge category={sighting.category} />
            {sighting.location_hidden && <SensitiveBadge />}
            {sighting.is_demo && <DemoBadge label="DEMO / FAKE RECORD" />}
          </div>

          <div>
            <h1 className="detail-heading">{sighting.common_name}</h1>
            {sighting.scientific_name && (
              <p className="scientific-name large">{sighting.scientific_name}</p>
            )}
          </div>

          {sighting.location_hidden && (
            <div className="alert alert-warn" role="status">
              <strong className="title-with-icon">
                <EyeOff size={16} />
                Sensitive Species Protection Active
              </strong>
              <p className="small-text" style={{ margin: "0.3rem 0 0" }}>
                Exact GPS coordinates are masked for all users. Only a generalized {sighting.location_blur_radius_m} m conservation zone is shown.
              </p>
            </div>
          )}

          {sighting.status === "corrected" && (
            <div className="correction-box">
              <strong>Verifier ID Correction</strong>
              <p className="small-text">
                Originally submitted as <strong>{sighting.submitted_common_name}</strong>
                {sighting.submitted_scientific_name
                  ? ` (${sighting.submitted_scientific_name})`
                  : ""}
                .
              </p>
              {sighting.verifier_note && (
                <p className="small-text muted">Note: {sighting.verifier_note}</p>
              )}
            </div>
          )}

          {sighting.status === "verified" && sighting.verifier_note && (
            <div className="alert alert-ok">
              <strong>Verifier Note:</strong> {sighting.verifier_note}
            </div>
          )}

          <div className="meta-list">
            <div>
              <UserIcon size={15} />
              <span>Observer: <strong>{sighting.observer_name}</strong></span>
            </div>
            <div>
              <Calendar size={15} />
              <span>Observed: <strong>{sighting.observed_at}</strong></span>
            </div>
            <div>
              <MapPin size={15} />
              <span>
                Location:{" "}
                <strong>
                  {sighting.location_hidden
                    ? `Protected Campus Zone (~${sighting.location_blur_radius_m}m zone around ${sighting.latitude.toFixed(4)}, ${sighting.longitude.toFixed(4)})`
                    : `${sighting.location_name ? `${sighting.location_name} — ` : ""}${sighting.latitude.toFixed(5)}, ${sighting.longitude.toFixed(5)}`}
                </strong>
              </span>
            </div>
          </div>

          {sighting.notes && (
            <div>
              <strong>Field Notes</strong>
              <p className="muted" style={{ margin: "0.3rem 0 0" }}>
                {sighting.notes}
              </p>
            </div>
          )}
        </div>
      </article>

      <section className="card stack-sm">
        <div className="card-header-inline">
          <h2>Observation Location</h2>
          {sighting.location_hidden && (
            <span className="small-text muted">
              <ShieldAlert size={14} style={{ verticalAlign: "text-bottom" }} /> Dashed 300 m privacy zone
            </span>
          )}
        </div>
        <div className="leaflet-frame detail-map-height">
          <MapContainer
            center={[sighting.latitude, sighting.longitude]}
            zoom={sighting.location_hidden ? 15 : 17}
            scrollWheelZoom={false}
            style={{ height: "100%", width: "100%" }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {sighting.location_hidden ? (
              <Circle
                center={[sighting.latitude, sighting.longitude]}
                radius={sighting.location_blur_radius_m || 300}
                pathOptions={{
                  color: "#b91c1c",
                  fillColor: "#ef4444",
                  fillOpacity: 0.18,
                  dashArray: "6 6",
                  weight: 2,
                }}
              />
            ) : (
              <Marker position={[sighting.latitude, sighting.longitude]} icon={markerIcon} />
            )}
          </MapContainer>
        </div>
      </section>

      <section className="card stack-md">
        <div className="card-header-inline">
          <div className="title-with-icon">
            <HelpCircle size={18} />
            <h2>Community ID Suggestions ({sighting.suggestions.length})</h2>
          </div>
          {sighting.is_unknown && (
            <span className="badge badge-unknown">Open for Unknown ID Help</span>
          )}
        </div>

        {sighting.suggestions.length === 0 ? (
          <p className="muted">No ID suggestions submitted yet.</p>
        ) : (
          <div className="stack-sm">
            {sighting.suggestions.map((sug) => (
              <div key={sug.id} className="suggestion-card">
                <div className="card-header-inline">
                  <div>
                    <strong>{sug.suggested_common_name}</strong>
                    {sug.suggested_scientific_name && (
                      <span className="scientific-name"> ({sug.suggested_scientific_name})</span>
                    )}
                  </div>
                  <div className="badge-row">
                    <CategoryBadge category={sug.suggested_category} />
                    <span
                      className={`badge ${
                        sug.status === "accepted"
                          ? "badge-ok"
                          : sug.status === "declined"
                          ? "badge-danger"
                          : "badge-pending"
                      }`}
                    >
                      {sug.status}
                    </span>
                  </div>
                </div>
                {sug.rationale && <p className="small-text" style={{ margin: "0.35rem 0" }}>{sug.rationale}</p>}
                <div className="small-text muted">
                  Suggested by {sug.suggester_name} on {sug.created_at.slice(0, 10)}
                </div>
              </div>
            ))}
          </div>
        )}

        {sighting.status !== "rejected" && (
          <div className="suggestion-form-box">
            <h3>
              <MessageSquarePlus size={16} style={{ verticalAlign: "text-bottom" }} /> Suggest an Identification
            </h3>
            {user ? (
              <form onSubmit={handleSuggestionSubmit} className="stack-sm">
                <div className="form-grid-3">
                  <label className="field">
                    <span>Suggested common name *</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      placeholder="e.g. Monarch Butterfly"
                      value={suggestedCommon}
                      onChange={(e) => setSuggestedCommon(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>Scientific name (optional)</span>
                    <input
                      type="text"
                      placeholder="e.g. Danaus plexippus"
                      value={suggestedSci}
                      onChange={(e) => setSuggestedSci(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>Category</span>
                    <select
                      value={suggestedCategory}
                      onChange={(e) => setSuggestedCategory(e.target.value as Category)}
                    >
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="field">
                  <span>Identification rationale / field clues</span>
                  <textarea
                    rows={2}
                    placeholder="Why do you think it's this species?"
                    value={rationale}
                    onChange={(e) => setRationale(e.target.value)}
                  />
                </label>

                {error && <div className="alert alert-error">{error}</div>}
                {suggestMsg && <div className="alert alert-ok">{suggestMsg}</div>}

                <div>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
                    {submitting ? "Posting..." : "Post ID Suggestion"}
                  </button>
                </div>
              </form>
            ) : (
              <p className="muted small-text">
                <Link to="/login" className="inline-link">Sign in</Link> to propose an ID for this sighting.
              </p>
            )}
          </div>
        )}
      </section>

      {sighting.logs.length > 0 && (
        <section className="card stack-sm">
          <h2>Verification Audit Log</h2>
          {sighting.logs.map((log) => (
            <div key={log.id} className="audit-row">
              <span className="badge badge-verifier">{log.action}</span>
              <span className="small-text">
                by <strong>{log.actor_name}</strong> ({log.created_at.slice(0, 10)})
                {log.note ? ` — ${log.note}` : ""}
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
