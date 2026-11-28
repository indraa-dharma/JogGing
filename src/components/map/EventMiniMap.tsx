"use client";

import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import type { MapDropOffPin } from "@/actions/map";
import { createJogGingPinIcon } from "@/components/map/leaflet-markers";

interface EventMiniMapProps {
  finishPin: MapDropOffPin | null;
  meetingPointLabel: string;
}

const JOGJA_CENTER: [number, number] = [-7.7956, 110.3695];

export default function EventMiniMap({ finishPin, meetingPointLabel }: EventMiniMapProps) {
  const center: [number, number] = finishPin
    ? [finishPin.latitude, finishPin.longitude]
    : JOGJA_CENTER;

  return (
    <MapContainer
      center={center}
      zoom={14}
      scrollWheelZoom={false}
      className="h-full w-full"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {finishPin && (
        <Marker
          position={[finishPin.latitude, finishPin.longitude]}
          icon={createJogGingPinIcon(finishPin.pin_category, true, true)}
        >
          <Popup>
            <div className="text-xs">
              <p className="font-bold text-slate-900">{finishPin.name}</p>
              <p className="text-slate-600">{finishPin.address ?? meetingPointLabel}</p>
            </div>
          </Popup>
        </Marker>
      )}
    </MapContainer>
  );
}
