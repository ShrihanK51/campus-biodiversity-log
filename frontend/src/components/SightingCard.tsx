import { Calendar, MapPin, MessageSquare } from "lucide-react";
import { Link } from "react-router-dom";
import type { SightingSummary } from "../types";
import { DemoBadge } from "./DemoBadge";
import { CategoryBadge, SensitiveBadge, StatusBadge } from "./StatusBadge";

export function SightingCard({ sighting }: { sighting: SightingSummary }) {
  return (
    <article className="sighting-card">
      <Link to={`/sightings/${sighting.id}`} className="sighting-thumb-link">
        <img
          src={sighting.photo_path}
          alt={sighting.common_name}
          className="sighting-thumb"
          loading="lazy"
        />
      </Link>

      <div className="sighting-card-body">
        <div className="badge-row">
          <StatusBadge status={sighting.status} />
          <CategoryBadge category={sighting.category} />
          {sighting.location_hidden && <SensitiveBadge />}
          {sighting.is_demo && <DemoBadge label="DEMO" />}
        </div>

        <Link to={`/sightings/${sighting.id}`} className="sighting-title">
          {sighting.common_name}
        </Link>

        {sighting.scientific_name && (
          <div className="scientific-name">{sighting.scientific_name}</div>
        )}

        {sighting.notes && <p className="sighting-notes-preview">{sighting.notes}</p>}

        <div className="sighting-meta">
          <span>
            <Calendar size={13} />
            {sighting.observed_at}
          </span>
          <span>
            <MapPin size={13} />
            {sighting.location_hidden
              ? "Protected Zone (~300m)"
              : sighting.location_name || `${sighting.latitude.toFixed(4)}, ${sighting.longitude.toFixed(4)}`}
          </span>
          {sighting.is_unknown && (
            <span>
              <MessageSquare size={13} />
              {sighting.suggestion_count} ID suggestion{sighting.suggestion_count === 1 ? "" : "s"}
            </span>
          )}
        </div>

        <div className="sighting-card-footer">
          <span className="small-text muted">By {sighting.observer_name}</span>
          <Link to={`/sightings/${sighting.id}`} className="btn btn-secondary btn-sm">
            {sighting.is_unknown ? "View & Suggest ID" : "View Details"}
          </Link>
        </div>
      </div>
    </article>
  );
}
