import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart3,
  CheckCircle2,
  Download,
  EyeOff,
  HelpCircle,
  Leaf,
  RotateCcw,
} from "lucide-react";
import { apiFetch, IS_STATIC_DEMO } from "../api/client";
import { buildStaticDemoCsv } from "../api/demoStaticBackend";
import { DemoBadge } from "../components/DemoBadge";
import { CategoryBadge, SensitiveBadge } from "../components/StatusBadge";
import { CATEGORY_OPTIONS, type DashboardAnalytics } from "../types";

export function DashboardPage() {
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (statusFilter) params.set("status", statusFilter);
    if (dateFrom) params.set("date_from", dateFrom);
    if (dateTo) params.set("date_to", dateTo);
    return params.toString();
  }, [category, statusFilter, dateFrom, dateTo]);

  useEffect(() => {
    setLoading(true);
    const suffix = queryString ? `?${queryString}` : "";
    apiFetch<DashboardAnalytics>(`/api/dashboard/analytics${suffix}`)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [queryString]);

  const exportUrl = queryString
    ? `/api/export/sightings.csv?${queryString}`
    : "/api/export/sightings.csv";

  const maxMonthly = useMemo(() => {
    if (!data || data.monthly_trends.length === 0) return 1;
    return Math.max(...data.monthly_trends.map((m) => m.total), 1);
  }, [data]);

  const maxCategory = useMemo(() => {
    if (!data || data.category_breakdown.length === 0) return 1;
    return Math.max(...data.category_breakdown.map((c) => c.count), 1);
  }, [data]);

  function resetFilters() {
    setCategory("");
    setStatusFilter("");
    setDateFrom("");
    setDateTo("");
  }

  function handleStaticCsvExport() {
    const csv = buildStaticDemoCsv(queryString);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "campus-biodiversity-sightings.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="stack-lg">
      <section className="card stack-md">
        <div className="card-header-inline">
          <div className="title-with-icon">
            <BarChart3 size={22} />
            <div>
              <h1>Biodiversity Trends &amp; Export</h1>
              <p className="muted small-text">
                Monthly observation activity across campus, taxonomic composition, and privacy-safe CSV export.
              </p>
            </div>
          </div>

          <div className="action-row">
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
              <RotateCcw size={14} />
              Reset
            </button>
            {IS_STATIC_DEMO ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={handleStaticCsvExport}>
                <Download size={15} />
                Export Filtered CSV
              </button>
            ) : (
              <a href={exportUrl} download="campus-biodiversity-sightings.csv" className="btn btn-primary btn-sm">
                <Download size={15} />
                Export Filtered CSV
              </a>
            )}
          </div>
        </div>

        <div className="map-filter-grid">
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

          <label className="field">
            <span>Status</span>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Active</option>
              <option value="verified">Verified</option>
              <option value="corrected">Corrected</option>
              <option value="pending">Pending Review</option>
              <option value="needs_id">Unknown • Needs ID</option>
            </select>
          </label>

          <label className="field">
            <span>From date</span>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </label>

          <label className="field">
            <span>To date</span>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </label>
        </div>

        <div className="small-text muted">
          Privacy notice: Exported CSV rows automatically keep sensitive species coordinates masked to 300 m zones and include an <code>is_demo</code> flag for seeded fake records.
        </div>
      </section>

      {loading && !data ? (
        <div className="card">
          <p className="muted">Loading biodiversity analytics...</p>
        </div>
      ) : data ? (
        <>
          <section className="stats-grid">
            <article className="stat-card">
              <div className="stat-label">
                <BarChart3 size={15} /> Total Observations
              </div>
              <strong className="stat-value">{data.summary.total_sightings}</strong>
              <small className="muted">{data.summary.demo_sightings_count} labelled fake demo</small>
            </article>

            <article className="stat-card">
              <div className="stat-label">
                <CheckCircle2 size={15} /> Verified / Corrected
              </div>
              <strong className="stat-value">
                {data.summary.verified_count + data.summary.corrected_count}
              </strong>
              <small className="muted">
                {data.summary.verified_count} verified • {data.summary.corrected_count} corrected
              </small>
            </article>

            <article className="stat-card">
              <div className="stat-label">
                <HelpCircle size={15} /> Unknown / Pending
              </div>
              <strong className="stat-value">
                {data.summary.needs_id_count + data.summary.pending_count}
              </strong>
              <small className="muted">
                {data.summary.needs_id_count} unknown • {data.summary.pending_count} pending
              </small>
            </article>

            <article className="stat-card">
              <div className="stat-label">
                <Leaf size={15} /> Distinct Species
              </div>
              <strong className="stat-value">{data.summary.distinct_species_count}</strong>
              <small className="muted">Across {data.summary.observer_count} observers</small>
            </article>

            <article className="stat-card">
              <div className="stat-label">
                <EyeOff size={15} /> Sensitive Protected
              </div>
              <strong className="stat-value">{data.summary.sensitive_sightings_count}</strong>
              <small className="muted">Exact locations masked</small>
            </article>
          </section>

          <section className="card stack-md">
            <div className="card-header-inline">
              <h2>Monthly Sightings Trend</h2>
              <div className="map-legend" style={{ paddingTop: 0 }}>
                <span><i className="legend-dot" style={{ background: "#1f5c3a" }} /> Verified / Corrected</span>
                <span><i className="legend-dot" style={{ background: "#d97706" }} /> Pending</span>
                <span><i className="legend-dot" style={{ background: "#6d28d9" }} /> Unknown</span>
              </div>
            </div>

            {data.monthly_trends.length === 0 ? (
              <p className="muted">No observations match the selected filters.</p>
            ) : (
              <div className="trend-chart-scroll">
                <div className="trend-chart" role="img" aria-label="Monthly biodiversity sightings chart">
                  {data.monthly_trends.map((pt) => {
                    const totalPct = Math.max(8, Math.round((pt.total / maxMonthly) * 100));
                    const verPct = pt.total > 0 ? (pt.verified / pt.total) * 100 : 0;
                    const penPct = pt.total > 0 ? (pt.pending / pt.total) * 100 : 0;
                    const unkPct = pt.total > 0 ? (pt.needs_id / pt.total) * 100 : 0;

                    return (
                      <div
                        key={pt.month}
                        className="trend-col"
                        title={`${pt.month}: ${pt.total} total (${pt.verified} verified/corrected, ${pt.pending} pending, ${pt.needs_id} unknown)`}
                      >
                        <span className="trend-count">{pt.total}</span>
                        <div className="trend-bar-track">
                          <div className="trend-bar-stack" style={{ height: `${totalPct}%` }}>
                            {unkPct > 0 && (
                              <div className="trend-seg-unknown" style={{ height: `${unkPct}%` }} />
                            )}
                            {penPct > 0 && (
                              <div className="trend-seg-pending" style={{ height: `${penPct}%` }} />
                            )}
                            {verPct > 0 && (
                              <div className="trend-seg-verified" style={{ height: `${verPct}%` }} />
                            )}
                          </div>
                        </div>
                        <span className="trend-label">{pt.month}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          <div className="page-grid two-col-desktop">
            <section className="card stack-sm">
              <h2>Observations by Category</h2>
              {data.category_breakdown.length === 0 ? (
                <p className="muted">No category data for current filters.</p>
              ) : (
                <div className="mini-bars">
                  {data.category_breakdown.map((cat) => (
                    <div key={cat.category} className="mini-bar-row">
                      <span className="mini-bar-label" style={{ textTransform: "capitalize" }}>
                        {cat.category}
                      </span>
                      <div className="mini-bar-track">
                        <div
                          className="mini-bar-fill"
                          style={{
                            width: `${Math.max(10, Math.round((cat.count / maxCategory) * 100))}%`,
                          }}
                        />
                      </div>
                      <strong className="mini-bar-count">{cat.count}</strong>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card stack-sm">
              <h2>Top Observed Species</h2>
              {data.top_species.length === 0 ? (
                <p className="muted">No species observations for current filters.</p>
              ) : (
                <div className="stack-sm">
                  {data.top_species.map((sp) => (
                    <div key={`${sp.slug}-${sp.common_name}`} className="top-species-row">
                      <div>
                        {sp.slug ? (
                          <Link to={`/species/${sp.slug}`} className="inline-link">
                            {sp.common_name}
                          </Link>
                        ) : (
                          <strong>{sp.common_name}</strong>
                        )}
                        {sp.scientific_name && (
                          <div className="scientific-name">{sp.scientific_name}</div>
                        )}
                        <div className="badge-row" style={{ marginTop: "0.25rem" }}>
                          <CategoryBadge category={sp.category} />
                          {sp.is_sensitive && <SensitiveBadge />}
                          {sp.is_demo && <DemoBadge label="DEMO" />}
                        </div>
                      </div>
                      <strong className="top-species-count">{sp.count}</strong>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      ) : (
        <div className="card">
          <p className="alert alert-error">Failed to load dashboard analytics.</p>
        </div>
      )}
    </div>
  );
}
