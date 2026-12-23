import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Camera, HelpCircle, Lock, UploadCloud } from "lucide-react";
import { apiFetch, ApiError } from "../api/client";
import { MapPicker } from "../components/MapPicker";
import { useAuth } from "../context/AuthContext";
import { CATEGORY_OPTIONS, type Category, type HealthResponse, type SightingDetail } from "../types";

export function LogSightingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [isUnknown, setIsUnknown] = useState(false);
  const [commonName, setCommonName] = useState("");
  const [scientificName, setScientificName] = useState("");
  const [category, setCategory] = useState<Category>("plant");
  const [observedAt, setObservedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [locationName, setLocationName] = useState("");
  const [latitude, setLatitude] = useState(37.4275);
  const [longitude, setLongitude] = useState(-122.1697);
  const [notes, setNotes] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<HealthResponse>("/api/health")
      .then((h) => {
        setLatitude(h.campus_center_lat);
        setLongitude(h.campus_center_lng);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] || null;
    setPhotoFile(file);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(file ? URL.createObjectURL(file) : null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!photoFile) {
      setError("Please attach or capture a photo of the sighting.");
      return;
    }
    if (!isUnknown && commonName.trim().length < 2) {
      setError("Please enter a common name or toggle 'Unknown species'.");
      return;
    }

    const formData = new FormData();
    formData.append("photo", photoFile);
    formData.append("is_unknown", String(isUnknown));
    formData.append("common_name", isUnknown ? "Unknown" : commonName.trim());
    if (!isUnknown && scientificName.trim()) {
      formData.append("scientific_name", scientificName.trim());
    }
    formData.append("category", category);
    formData.append("latitude", String(latitude));
    formData.append("longitude", String(longitude));
    if (locationName.trim()) {
      formData.append("location_name", locationName.trim());
    }
    formData.append("observed_at", observedAt);
    if (notes.trim()) {
      formData.append("notes", notes.trim());
    }

    setSubmitting(true);
    try {
      const created = await apiFetch<SightingDetail>("/api/sightings", {
        method: "POST",
        body: formData,
      });
      navigate(`/sightings/${created.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit sighting.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <section className="card stack-md">
        <h2>Sign in Required</h2>
        <p className="muted">
          Students and verifiers must sign in before logging a campus biodiversity sighting.
        </p>
        <div>
          <Link to="/login" className="btn btn-primary">
            Sign in or Use Demo Account
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="stack-lg">
      <section className="card stack-md">
        <div className="card-header-inline">
          <div>
            <h1>Log a Campus Sighting</h1>
            <p className="muted small-text">
              Upload a field photo, pin the spot on the campus map, or mark as{" "}
              <strong>Unknown</strong> for community ID help.
            </p>
          </div>
          <span className="badge badge-ok">
            <Lock size={12} />
            EXIF GPS Stripped
          </span>
        </div>

        <form onSubmit={handleSubmit} className="stack-md">
          <div className="upload-box">
            <label className="upload-label">
              <Camera size={22} />
              <span>{photoFile ? `Selected: ${photoFile.name}` : "Choose or capture a photo"}</span>
              <small className="muted">
                JPEG, PNG, or WebP up to 10 MB • Embedded EXIF GPS is automatically stripped.
              </small>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="sr-only-input"
              />
            </label>
            {previewUrl && (
              <img src={previewUrl} alt="Sighting preview" className="upload-preview" />
            )}
          </div>

          <label className="toggle-card">
            <input
              type="checkbox"
              checked={isUnknown}
              onChange={(e) => {
                const checked = e.target.checked;
                setIsUnknown(checked);
                if (checked) {
                  setCommonName("Unknown");
                  setScientificName("");
                } else if (commonName === "Unknown") {
                  setCommonName("");
                }
              }}
            />
            <div>
              <strong className="title-with-icon">
                <HelpCircle size={16} />
                Mark as &ldquo;Unknown&rdquo; (Ask peers &amp; verifiers to suggest an ID)
              </strong>
              <div className="small-text muted">
                Enable this if you aren&apos;t sure of the species yet. Others can propose identifications on the sighting page.
              </div>
            </div>
          </label>

          <div className="form-grid-2">
            <label className="field">
              <span>Common name {isUnknown ? "(auto-set)" : "*"}</span>
              <input
                type="text"
                required={!isUnknown}
                disabled={isUnknown}
                placeholder="e.g. Western Honey Bee"
                value={isUnknown ? "Unknown" : commonName}
                onChange={(e) => setCommonName(e.target.value)}
              />
            </label>

            <label className="field">
              <span>Scientific name (optional)</span>
              <input
                type="text"
                disabled={isUnknown}
                placeholder="e.g. Apis mellifera"
                value={isUnknown ? "" : scientificName}
                onChange={(e) => setScientificName(e.target.value)}
              />
            </label>
          </div>

          <div className="form-grid-2">
            <label className="field">
              <span>Category *</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Observation date *</span>
              <input
                type="date"
                required
                value={observedAt}
                onChange={(e) => setObservedAt(e.target.value)}
              />
            </label>
          </div>

          <label className="field">
            <span>Campus landmark / micro-habitat (optional)</span>
            <input
              type="text"
              placeholder="e.g. South Courtyard Planter, North Pond Trail"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
            />
          </label>

          <div className="field">
            <span>Location on Campus Map *</span>
            <MapPicker
              latitude={latitude}
              longitude={longitude}
              onChange={(lat, lng) => {
                setLatitude(lat);
                setLongitude(lng);
              }}
            />
          </div>

          <label className="field">
            <span>Field notes</span>
            <textarea
              rows={3}
              placeholder="Describe habitat, behavior, flower/leaf details, or count..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>

          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
            <UploadCloud size={18} />
            {submitting ? "Uploading & Saving Sighting..." : "Submit Sighting"}
          </button>
        </form>
      </section>
    </div>
  );
}
