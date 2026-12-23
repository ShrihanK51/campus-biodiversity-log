import L from "leaflet";
import type { SightingStatus } from "../types";

export function createPinIcon(options: {
  status?: SightingStatus | "picker";
  isUnknown?: boolean;
}): L.DivIcon {
  const { status = "verified", isUnknown = false } = options;

  let color = "#1f5c3a";
  let glyph = "●";

  if (status === "picker") {
    color = "#0f766e";
    glyph = "+";
  } else if (isUnknown || status === "needs_id") {
    color = "#6d28d9";
    glyph = "?";
  } else if (status === "pending") {
    color = "#b45309";
    glyph = "◷";
  } else if (status === "corrected") {
    color = "#1d4ed8";
    glyph = "✓";
  } else if (status === "rejected") {
    color = "#991b1b";
    glyph = "×";
  }

  return L.divIcon({
    className: "cbl-div-icon",
    html: `<div style="
      width: 30px;
      height: 30px;
      border-radius: 50% 50% 50% 0;
      background: ${color};
      border: 2px solid #ffffff;
      box-shadow: 0 2px 6px rgba(0,0,0,0.32);
      transform: rotate(-45deg);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #ffffff;
      font-weight: 800;
      font-size: 13px;
    "><span style="transform: rotate(45deg);">${glyph}</span></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28],
  });
}
