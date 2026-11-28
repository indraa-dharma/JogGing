"use client";

import { useEffect } from "react";
import { Circle, MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import type { MapDropOffPin } from "@/actions/map";
import { createJogGingPinIcon, createUserLocationIcon } from "@/components/map/leaflet-markers";
import { CHECKOUT_RADIUS_METERS } from "@/lib/geo";

interface LiveTrackerLeafletProps {
  routeLatLngs: [number, number][];
  userPosition: [number, number] | null;
  pins: MapDropOffPin[];
  nearestOpenPin: MapDropOffPin | null;
  isWithinGeofence: boolean;
  onSelectPin: (pin: MapDropOffPin) => void;
}

const JOGJA_CENTER: [number, number] = [-7.7956, 110.3695];

function FollowUser({ position }: { position: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.setView(position, Math.max(map.getZoom(), 15), { animate: true });
    }
  }, [position, map]);
  return null;
}

export default function LiveTrackerLeaflet({
  routeLatLngs,
  userPosition,
  pins,
  nearestOpenPin,
  isWithinGeofence,
  onSelectPin,
}: LiveTrackerLeafletProps) {
  return (
    <MapContainer
      center={userPosition ?? JOGJA_CENTER}
      zoom={15}
      scrollWheelZoom
      className="h-full w-full"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FollowUser position={userPosition} />

      {routeLatLngs.length >= 2 && (
        <Polyline
          positions={routeLatLngs}
          pathOptions={{ color: "#10B981", weight: 5, opacity: 0.95 }}
        />
      )}

      {userPosition && (
        <Marker position={userPosition} icon={createUserLocationIcon()} interactive={false} />
      )}

      {pins.map((pin) => (
        <Marker
          key={pin.id}
          position={[pin.latitude, pin.longitude]}
          icon={createJogGingPinIcon(
            pin.pin_category,
            pin.is_open_now,
            nearestOpenPin?.id === pin.id,
          )}
          eventHandlers={{
            click: () => onSelectPin(pin),
          }}
        />
      ))}

      {nearestOpenPin && (
        <Circle
          center={[nearestOpenPin.latitude, nearestOpenPin.longitude]}
          radius={CHECKOUT_RADIUS_METERS}
          pathOptions={{
            color: isWithinGeofence ? "#10B981" : "#0EA5E9",
            fillColor: isWithinGeofence ? "#10B981" : "#0EA5E9",
            fillOpacity: isWithinGeofence ? 0.22 : 0.12,
            weight: 2,
            dashArray: isWithinGeofence ? undefined : "6 6",
          }}
        />
      )}
    </MapContainer>
  );
}
