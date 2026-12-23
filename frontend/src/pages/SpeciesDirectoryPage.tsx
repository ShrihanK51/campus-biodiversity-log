import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, EyeOff, Search } from "lucide-react";
import { apiFetch } from "../api/client";
import { DemoBadge } from "../components/DemoBadge";
import { CategoryBadge, SensitiveBadge } from "../components/StatusBadge";
import { CATEGORY_OPTIONS, type SpeciesSummary } from "../types";

export function SpeciesDirectoryPage() {
  const [speciesList, setSpeciesList] = useState<SpeciesSummary[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [sensitiveOnly, setSensitiveOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (category) params.set("category", category);
    if (sensitiveOnly) params.set("sensitive_only", "true");

    setLoading(true);
    apiFetch<SpeciesSummary[]>(`/api/species?${params.toString()}`)
      .then(setSpeciesList)
      .catch(() => setSpeciesList([]))
      .finally(() => setLoading(false));
  }, [search, category, sensitiveOnly]);

  return (
    <div className="stack-lg">
      <section className="card stack-md">
        <div className="card-header-inline">
          <div className="title-with-icon">
            <BookOpen size={22} />
            <div>
              <h1>Campus Species Atlas</h1>
              <p className="muted small-text">
                Select any species to view its dedicated campus page, photo gallery, seasonal activity, and distribution map.
              </p>
            </div>
          </div>
        </div>

        <div className="form-grid-3">
          <label className="field">
            <span className="title-with-icon">
              <Search size={14} /> Search species
            </span>
            <input
              type="search"
              placeholder="Search common or scientific name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>

          <label className="field">
            <span>Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All Categories</option>
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div className="field" style={{ justifyContent: "flex-end" }}>
            <label className="checkbox-inline" style={{ minHeight: "44px" }}>
              <input
                type="checkbox"
                checked={sensitiveOnly}
                onChange={(e) => setSensitiveOnly(e.target.checked)}
              />
              <span>Sensitive species only</span>
            </label>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="card">
          <p className="muted">Loading species catalog...</p>
        </div>
      ) : speciesList.length === 0 ? (
        <div className="card">
          <p className="muted">No species match your search.</p>
        </div>
      ) : (
        <div className="sighting-grid">
          {speciesList.map((sp) => (
            <article key={sp.id} className="sighting-card">
              <Link to={`/species/${sp.slug}`} className="sighting-thumb-link">
                {sp.cover_photo_path ? (
                  <img
                    src={sp.cover_photo_path}
                    alt={sp.common_name}
                    className="sighting-thumb"
                    loading="lazy"
                  />
                ) : (
                  <div className="sighting-thumb-placeholder">No photo yet</div>
                )}
              </Link>

              <div className="sighting-card-body">
                <div className="badge-row">
                  <CategoryBadge category={sp.category} />
                  {sp.is_sensitive && <SensitiveBadge />}
                  {sp.is_demo && <DemoBadge label="DEMO" />}
                </div>

                <Link to={`/species/${sp.slug}`} className="sighting-title">
                  {sp.common_name}
                </Link>
                {sp.scientific_name && (
                  <div className="scientific-name">{sp.scientific_name}</div>
                )}
                {sp.description && (
                  <p className="sighting-notes-preview">{sp.description}</p>
                )}

                <div className="sighting-card-footer" style={{ marginTop: "auto" }}>
                  <span className="small-text muted">
                    {sp.sighting_count} sighting{sp.sighting_count === 1 ? "" : "s"} ({sp.verified_count} verified)
                  </span>
                  <Link to={`/species/${sp.slug}`} className="btn btn-secondary btn-sm">
                    {sp.is_sensitive ? <EyeOff size={13} /> : null}
                    Open Page
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
