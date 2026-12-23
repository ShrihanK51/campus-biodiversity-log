import { useEffect, useState } from "react";
import { Crosshair } from "lucide-react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { createPinIcon } from "./mapIcons";

interface MapPickerProps {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
}

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng]);
  }, [lat, lng, map]);
  return null;
}

export function MapPicker({ latitude, longitude, onChange }: MapPickerProps) {
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const pickerIcon = createPinIcon({ status: "picker" });

  function handleUseGps() {
    if (!navigator.geolocation) {
      setGeoStatus("Browser GPS is unavailable here. Tap the map to choose a point.");
      return;
    }
    setGeoStatus("Locating via GPS...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange(
          Number(pos.coords.latitude.toFixed(6)),
          Number(pos.coords.longitude.toFixed(6))
        );
        setGeoStatus("GPS coordinates applied.");
      },
      () => {
        setGeoStatus("Location permission denied or unavailable. Tap the map instead.");
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  }

  return (
    <div className="stack-sm">
      <div className="map-picker-toolbar">
        <span className="small-text muted">
          Tap/click the map to place the sighting pin, or use GPS.
        </span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={handleUseGps}>
          <Crosshair size={15} />
          Use my GPS
        </button>
      </div>

      <div className="leaflet-frame picker-height">
        <MapContainer
          center={[latitude, longitude]}
          zoom={16}
          scrollWheelZoom={false}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickHandler onPick={onChange} />
          <Recenter lat={latitude} lng={longitude} />
          <Marker position={[latitude, longitude]} icon={pickerIcon} />
        </MapContainer>
      </div>

      <div className="coord-readout">
        <span>
          Selected: <code>{latitude.toFixed(6)}, {longitude.toFixed(6)}</code>
        </span>
        {geoStatus && <span className="small-text muted">{geoStatus}</span>}
      </div>
    </div>
  );
}
