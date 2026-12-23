import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { EyeOff, Filter, List, Map as MapIcon, RotateCcw, Search } from "lucide-react";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { apiFetch } from "../api/client";
import { DemoBadge } from "../components/DemoBadge";
import { createPinIcon } from "../components/mapIcons";
import { SightingCard } from "../components/SightingCard";
import { CategoryBadge, SensitiveBadge, StatusBadge } from "../components/StatusBadge";
import { CATEGORY_OPTIONS, type HealthResponse, type SightingSummary } from "../types";

function MapAutoFit({ points }: { points: SightingSummary[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    const lats = points.map((p) => p.latitude);
    const lngs = points.map((p) => p.longitude);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    if (Math.abs(maxLat - minLat) < 0.0005 && Math.abs(maxLng - minLng) < 0.0005) {
      map.setView([minLat, minLng], 16);
    } else {
      map.fitBounds(
        [
          [minLat, minLng],
          [maxLat, maxLng],
        ],
        { padding: [36, 36], maxZoom: 16 }
      );
    }
  }, [points, map]);
  return null;
}

export function SpeciesMapPage() {
  const [sightings, setSightings] = useState<SightingSummary[]>([]);
  const [center, setCenter] = useState<[number, number]>([37.4275, -122.1697]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [onlySensitive, setOnlySensitive] = useState(false);
  const [mobileView, setMobileView] = useState<"map" | "list">("map");

  useEffect(() => {
    apiFetch<HealthResponse>("/api/health")
      .then((h) => setCenter([h.campus_center_lat, h.campus_center_lng]))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (category) params.set("category", category);
    if (statusFilter) params.set("status", statusFilter);
    if (dateFrom) params.set("date_from", dateFrom);
    if (dateTo) params.set("date_to", dateTo);
    params.set("limit", "300");

    setLoading(true);
    apiFetch<SightingSummary[]>(`/api/sightings?${params.toString()}`)
      .then((rows) => setSightings(rows.filter((r) => r.status !== "rejected" || statusFilter === "rejected")))
      .catch(() => setSightings([]))
      .finally(() => setLoading(false));
  }, [search, category, statusFilter, dateFrom, dateTo]);

  const filteredSightings = useMemo(() => {
    if (!onlySensitive) return sightings;
    return sightings.filter((s) => s.location_hidden);
  }, [sightings, onlySensitive]);

  function resetFilters() {
    setSearch("");
    setCategory("");
    setStatusFilter("");
    setDateFrom("");
    setDateTo("");
    setOnlySensitive(false);
  }

  return (
    <div className="stack-lg">
      <section className="card stack-md">
        <div className="card-header-inline">
          <div>
            <h1>Campus Species Map</h1>
            <p className="muted small-text">
              Explore observations across campus. Sensitive species are masked as dashed 300 m conservation zones.
            </p>
          </div>
          <div className="action-row">
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
              <RotateCcw size={14} />
              Reset Filters
            </button>
          </div>
        </div>

        <div className="map-filter-grid">
          <label className="field">
            <span className="title-with-icon">
              <Search size={14} /> Search species
            </span>
            <input
              type="search"
              placeholder="Common or scientific name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="title-with-icon">
              <Filter size={14} /> Category
            </span>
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

        <div className="card-header-inline">
          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={onlySensitive}
              onChange={(e) => setOnlySensitive(e.target.checked)}
            />
            <span>Show only protected sensitive species zones</span>
          </label>

          <div className="mobile-view-switch">
            <button
              type="button"
              className={mobileView === "map" ? "pill-btn active" : "pill-btn"}
              onClick={() => setMobileView("map")}
            >
              <MapIcon size={14} /> Map ({filteredSightings.length})
            </button>
            <button
              type="button"
              className={mobileView === "list" ? "pill-btn active" : "pill-btn"}
              onClick={() => setMobileView("list")}
            >
              <List size={14} /> List ({filteredSightings.length})
            </button>
          </div>
        </div>

        <div className="map-legend">
          <span><i className="legend-dot" style={{ background: "#1f5c3a" }} /> Verified</span>
          <span><i className="legend-dot" style={{ background: "#1d4ed8" }} /> Corrected</span>
          <span><i className="legend-dot" style={{ background: "#b45309" }} /> Pending</span>
          <span><i className="legend-dot" style={{ background: "#6d28d9" }} /> Unknown (?)</span>
          <span><i className="legend-zone" /> Sensitive (300m Zone)</span>
        </div>
      </section>

      <section className={mobileView === "list" ? "hide-on-mobile" : ""}>
        <div className="leaflet-frame species-map-height">
          <MapContainer
            center={center}
            zoom={16}
            scrollWheelZoom={true}
            style={{ height: "100%", width: "100%" }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapAutoFit points={filteredSightings} />

            {filteredSightings.map((item) =>
              item.location_hidden ? (
                <Circle
                  key={`zone-${item.id}`}
                  center={[item.latitude, item.longitude]}
                  radius={item.location_blur_radius_m || 300}
                  pathOptions={{
                    color: "#b91c1c",
                    fillColor: "#ef4444",
                    fillOpacity: 0.18,
                    dashArray: "6 6",
                    weight: 2,
                  }}
                >
                  <Popup>
                    <div className="map-popup">
                      <div className="badge-row">
                        <SensitiveBadge />
                        {item.is_demo && <DemoBadge label="DEMO" />}
                      </div>
                      <strong>{item.common_name}</strong>
                      {item.scientific_name && (
                        <div className="scientific-name">{item.scientific_name}</div>
                      )}
                      <div className="small-text muted">
                        <EyeOff size={12} /> Exact location hidden (300 m zone)
                      </div>
                      <div className="action-row">
                        <Link to={`/sightings/${item.id}`} className="inline-link small-text">
                          Sighting #{item.id}
                        </Link>
                        {item.species_slug && (
                          <Link to={`/species/${item.species_slug}`} className="inline-link small-text">
                            Species Page
                          </Link>
                        )}
                      </div>
                    </div>
                  </Popup>
                </Circle>
              ) : (
                <Marker
                  key={`pin-${item.id}`}
                  position={[item.latitude, item.longitude]}
                  icon={createPinIcon({ status: item.status, isUnknown: item.is_unknown })}
                >
                  <Popup>
                    <div className="map-popup">
                      <img src={item.photo_path} alt={item.common_name} className="popup-thumb" />
                      <div className="badge-row">
                        <StatusBadge status={item.status} />
                        <CategoryBadge category={item.category} />
                        {item.is_demo && <DemoBadge label="DEMO" />}
                      </div>
                      <strong>{item.common_name}</strong>
                      {item.scientific_name && (
                        <div className="scientific-name">{item.scientific_name}</div>
                      )}
                      <div className="small-text muted">{item.observed_at}</div>
                      <div className="action-row">
                        <Link to={`/sightings/${item.id}`} className="inline-link small-text">
                          View Sighting
                        </Link>
                        {item.species_slug && (
                          <Link to={`/species/${item.species_slug}`} className="inline-link small-text">
                            Species Page
                          </Link>
                        )}
                      </div>
                    </div>
                  </Popup>
                </Marker>
              )
            )}
          </MapContainer>
        </div>
      </section>

      <section className={mobileView === "map" ? "stack-md desktop-or-list" : "stack-md"}>
        <h2>
          Matching Sightings ({loading ? "..." : filteredSightings.length})
        </h2>
        {filteredSightings.length === 0 && !loading ? (
          <div className="card">
            <p className="muted">No sightings match your current map filters.</p>
          </div>
        ) : (
          <div className="sighting-grid">
            {filteredSightings.map((item) => (
              <SightingCard key={item.id} sighting={item} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
