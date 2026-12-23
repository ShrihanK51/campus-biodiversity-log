import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { apiFetch, ApiError } from "../api/client";
import { DemoBadge } from "../components/DemoBadge";
import { CategoryBadge, SensitiveBadge, StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { CATEGORY_OPTIONS, type Category, type SightingDetail } from "../types";

type QueueTab = "all_open" | "needs_id" | "pending" | "reviewed";

export function VerifierQueuePage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<QueueTab>("all_open");
  const [items, setItems] = useState<SightingDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Inline correction state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [corrCommon, setCorrCommon] = useState("");
  const [corrSci, setCorrSci] = useState("");
  const [corrCategory, setCorrCategory] = useState<Category>("plant");
  const [corrNote, setCorrNote] = useState("");
  const [corrSensitive, setCorrSensitive] = useState(false);
  const [corrSpeciesSensitive, setCorrSpeciesSensitive] = useState(false);

  // Inline reject state
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectNote, setRejectNote] = useState("");

  const loadQueue = useCallback(async () => {
    if (user?.role !== "verifier") {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<SightingDetail[]>(`/api/verifier/queue?status=${tab}`);
      setItems(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load verifier queue.");
    } finally {
      setLoading(false);
    }
  }, [tab, user?.role]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  function openCorrection(item: SightingDetail) {
    setRejectingId(null);
    setEditingId(item.id);
    setCorrCommon(item.is_unknown ? "" : item.common_name);
    setCorrSci(item.scientific_name || "");
    const validCat = CATEGORY_OPTIONS.some((c) => c.value === item.category)
      ? (item.category as Category)
      : "other";
    setCorrCategory(validCat);
    setCorrNote(item.verifier_note || "");
    setCorrSensitive(item.location_hidden);
    setCorrSpeciesSensitive(false);
  }

  async function handleApprove(item: SightingDetail) {
    setBusyId(item.id);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/verifier/sightings/${item.id}/approve`, {
        method: "POST",
        body: JSON.stringify({ note: "Approved by verifier." }),
      });
      setFeedback(`Approved sighting #${item.id} (${item.common_name}).`);
      await loadQueue();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not approve sighting.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleAcceptSuggestion(item: SightingDetail, suggestionId: number, name: string) {
    setBusyId(item.id);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/verifier/sightings/${item.id}/accept-suggestion/${suggestionId}`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setFeedback(`Accepted suggestion "${name}" for sighting #${item.id}.`);
      await loadQueue();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not accept suggestion.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleSensitivity(item: SightingDetail) {
    setBusyId(item.id);
    setError(null);
    setFeedback(null);
    const nextSensitive = !item.location_hidden;
    try {
      await apiFetch(`/api/verifier/sightings/${item.id}/sensitivity`, {
        method: "POST",
        body: JSON.stringify({
          is_sensitive: nextSensitive,
          apply_to_species: false,
          note: nextSensitive
            ? "Marked sensitive by verifier — exact coordinates hidden."
            : "Sensitivity cleared by verifier.",
        }),
      });
      setFeedback(
        nextSensitive
          ? `Protected sighting #${item.id}: exact coordinates are now hidden (300 m zone).`
          : `Cleared sensitivity flag on sighting #${item.id}.`
      );
      await loadQueue();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update sensitivity.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCorrectionSubmit(event: FormEvent, sightingId: number) {
    event.preventDefault();
    setBusyId(sightingId);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/verifier/sightings/${sightingId}/correct`, {
        method: "POST",
        body: JSON.stringify({
          common_name: corrCommon,
          scientific_name: corrSci || null,
          category: corrCategory,
          note: corrNote || null,
          mark_sensitive: corrSensitive,
          mark_species_sensitive: corrSpeciesSensitive,
        }),
      });
      setEditingId(null);
      setFeedback(`Corrected sighting #${sightingId} to "${corrCommon}".`);
      await loadQueue();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save correction.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRejectSubmit(event: FormEvent, sightingId: number) {
    event.preventDefault();
    setBusyId(sightingId);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/verifier/sightings/${sightingId}/reject`, {
        method: "POST",
        body: JSON.stringify({ note: rejectNote }),
      });
      setRejectingId(null);
      setRejectNote("");
      setFeedback(`Rejected sighting #${sightingId}.`);
      await loadQueue();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reject sighting.");
    } finally {
      setBusyId(null);
    }
  }

  if (!user || user.role !== "verifier") {
    return (
      <section className="card stack-md">
        <div className="card-header-inline">
          <h2>Verifier Access Required</h2>
          <span className="badge badge-verifier">Verifier Only</span>
        </div>
        <p className="muted">
          Only users with the <strong>verifier</strong> role can approve, correct, reject, or hide locations of sensitive sightings.
        </p>
        <div>
          <Link to="/login" className="btn btn-primary">
            Sign in with Verifier Account
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="stack-lg">
      <section className="card stack-md">
        <div className="card-header-inline">
          <div className="title-with-icon">
            <ShieldCheck size={22} />
            <div>
              <h1>Verifier Moderation Queue</h1>
              <p className="muted small-text">
                Approve sightings, accept community IDs on Unknown records, correct misidentifications, and mask sensitive species coordinates.
              </p>
            </div>
          </div>
          <span className="badge badge-verifier">Exact coords masked once sensitive</span>
        </div>

        <div className="filter-pills">
          <button
            type="button"
            className={tab === "all_open" ? "pill-btn active" : "pill-btn"}
            onClick={() => setTab("all_open")}
          >
            Needs Review
          </button>
          <button
            type="button"
            className={tab === "needs_id" ? "pill-btn active" : "pill-btn"}
            onClick={() => setTab("needs_id")}
          >
            Unknown • Needs ID
          </button>
          <button
            type="button"
            className={tab === "pending" ? "pill-btn active" : "pill-btn"}
            onClick={() => setTab("pending")}
          >
            Pending
          </button>
          <button
            type="button"
            className={tab === "reviewed" ? "pill-btn active" : "pill-btn"}
            onClick={() => setTab("reviewed")}
          >
            Reviewed History
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {feedback && <div className="alert alert-ok">{feedback}</div>}
      </section>

      {loading ? (
        <div className="card">
          <p className="muted">Loading queue...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="card">
          <p className="muted">No sightings in this queue view.</p>
        </div>
      ) : (
        <div className="stack-md">
          {items.map((item) => {
            const isBusy = busyId === item.id;
            return (
              <article key={item.id} className="card queue-card">
                <div className="queue-main">
                  <Link to={`/sightings/${item.id}`} className="queue-thumb-wrap">
                    <img
                      src={item.photo_path}
                      alt={item.common_name}
                      className="queue-thumb"
                    />
                  </Link>

                  <div className="stack-sm" style={{ flex: 1 }}>
                    <div className="badge-row">
                      <StatusBadge status={item.status} />
                      <CategoryBadge category={item.category} />
                      {item.location_hidden && <SensitiveBadge />}
                      {item.is_demo && <DemoBadge label="DEMO / FAKE" />}
                    </div>

                    <div className="card-header-inline">
                      <div>
                        <Link to={`/sightings/${item.id}`} className="sighting-title">
                          #{item.id} — {item.common_name}
                        </Link>
                        {item.scientific_name && (
                          <div className="scientific-name">{item.scientific_name}</div>
                        )}
                      </div>
                      <Link to={`/sightings/${item.id}`} className="btn btn-ghost btn-sm">
                        Open Detail
                      </Link>
                    </div>

                    <div className="small-text muted">
                      Observer: <strong>{item.observer_name}</strong> • Observed: {item.observed_at} •{" "}
                      {item.location_hidden
                        ? `Protected Zone (~${item.location_blur_radius_m}m around ${item.latitude.toFixed(4)}, ${item.longitude.toFixed(4)})`
                        : `${item.location_name || "Campus"} (${item.latitude.toFixed(5)}, ${item.longitude.toFixed(5)})`}
                    </div>

                    {item.notes && <p className="small-text" style={{ margin: 0 }}>{item.notes}</p>}

                    {item.suggestions.length > 0 && (
                      <div className="queue-suggestions">
                        <strong className="small-text">
                          <Sparkles size={13} style={{ verticalAlign: "text-bottom" }} /> Community ID Suggestions:
                        </strong>
                        {item.suggestions.map((sug) => (
                          <div key={sug.id} className="queue-suggestion-row">
                            <div className="small-text">
                              <strong>{sug.suggested_common_name}</strong>
                              {sug.suggested_scientific_name ? ` (${sug.suggested_scientific_name})` : ""} —{" "}
                              <span className="muted">
                                by {sug.suggester_name} ({sug.status})
                              </span>
                              {sug.rationale && <div className="muted">{sug.rationale}</div>}
                            </div>
                            {sug.status === "open" && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={isBusy}
                                onClick={() =>
                                  handleAcceptSuggestion(item, sug.id, sug.suggested_common_name)
                                }
                              >
                                <Check size={14} />
                                Accept Suggested ID
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="action-row" style={{ paddingTop: "0.35rem" }}>
                      {!item.is_unknown && item.status !== "verified" && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={isBusy}
                          onClick={() => handleApprove(item)}
                        >
                          <Check size={15} />
                          Approve
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={isBusy}
                        onClick={() =>
                          editingId === item.id ? setEditingId(null) : openCorrection(item)
                        }
                      >
                        <Edit3 size={15} />
                        {editingId === item.id ? "Close Editor" : "Correct ID"}
                      </button>

                      <button
                        type="button"
                        className={`btn btn-sm ${item.location_hidden ? "btn-secondary" : "btn-warn"}`}
                        disabled={isBusy}
                        onClick={() => handleToggleSensitivity(item)}
                      >
                        {item.location_hidden ? <Eye size={15} /> : <EyeOff size={15} />}
                        {item.location_hidden ? "Unmark Sensitive" : "Hide Location (Sensitive)"}
                      </button>

                      {item.status !== "rejected" && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingId(null);
                            setRejectingId(rejectingId === item.id ? null : item.id);
                          }}
                        >
                          <XCircle size={15} />
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {editingId === item.id && (
                  <form
                    onSubmit={(e) => handleCorrectionSubmit(e, item.id)}
                    className="inline-verifier-form stack-sm"
                  >
                    <strong>Correct Species Identification (preserves student submission)</strong>
                    <div className="form-grid-3">
                      <label className="field">
                        <span>Corrected common name *</span>
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={corrCommon}
                          onChange={(e) => setCorrCommon(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        <span>Scientific name</span>
                        <input
                          type="text"
                          value={corrSci}
                          onChange={(e) => setCorrSci(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        <span>Category</span>
                        <select
                          value={corrCategory}
                          onChange={(e) => setCorrCategory(e.target.value as Category)}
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
                      <span>Verifier note</span>
                      <input
                        type="text"
                        placeholder="Explain correction or field mark..."
                        value={corrNote}
                        onChange={(e) => setCorrNote(e.target.value)}
                      />
                    </label>
                    <div className="action-row">
                      <label className="checkbox-inline">
                        <input
                          type="checkbox"
                          checked={corrSensitive}
                          onChange={(e) => setCorrSensitive(e.target.checked)}
                        />
                        <span>Hide exact location (sensitive sighting)</span>
                      </label>
                      <label className="checkbox-inline">
                        <input
                          type="checkbox"
                          checked={corrSpeciesSensitive}
                          onChange={(e) => {
                            setCorrSpeciesSensitive(e.target.checked);
                            if (e.target.checked) setCorrSensitive(true);
                          }}
                        />
                        <span>Mark entire species sensitive</span>
                      </label>
                    </div>
                    <div className="action-row">
                      <button type="submit" className="btn btn-primary btn-sm" disabled={isBusy}>
                        Save Correction
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {rejectingId === item.id && (
                  <form
                    onSubmit={(e) => handleRejectSubmit(e, item.id)}
                    className="inline-verifier-form stack-sm"
                  >
                    <label className="field">
                      <span>Rejection reason *</span>
                      <input
                        type="text"
                        required
                        minLength={3}
                        placeholder="e.g. Blurry non-wildlife photo or duplicate upload"
                        value={rejectNote}
                        onChange={(e) => setRejectNote(e.target.value)}
                      />
                    </label>
                    <div className="action-row">
                      <button type="submit" className="btn btn-danger btn-sm" disabled={isBusy}>
                        Confirm Rejection
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setRejectingId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
