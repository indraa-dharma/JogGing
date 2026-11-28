"use client";

import { useEffect } from "react";
import { Circle, MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import type { MapDropOffPin } from "@/actions/map";
import { createJogGingPinIcon, createUserLocationIcon } from "@/components/map/leaflet-markers";
import { CHECKOUT_RADIUS_METERS, isWithinCheckOutRadius } from "@/lib/geo";

interface DropOffLeafletCanvasProps {
  pins: MapDropOffPin[];
  userPosition: [number, number] | null; // [lat, lng]
  selectedPin: MapDropOffPin | null;
  onSelectPin: (pin: MapDropOffPin) => void;
  focusCoords: [number, number] | null;
}

const JOGJA_CENTER: [number, number] = [-7.7956, 110.3695];

function MapController({ focusCoords }: { focusCoords: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (focusCoords) {
      map.flyTo(focusCoords, 15, { duration: 0.6 });
    }
  }, [focusCoords, map]);
  return null;
}

export default function DropOffLeafletCanvas({
  pins,
  userPosition,
  selectedPin,
  onSelectPin,
  focusCoords,
}: DropOffLeafletCanvasProps) {
  const userInSelectedRadius =
    selectedPin && userPosition
      ? isWithinCheckOutRadius(
          [userPosition[1], userPosition[0]],
          [selectedPin.longitude, selectedPin.latitude],
        )
      : false;

  return (
    <MapContainer
      center={userPosition ?? JOGJA_CENTER}
      zoom={13}
      scrollWheelZoom
      className="h-full w-full"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapController focusCoords={focusCoords} />

      {userPosition && (
        <Marker position={userPosition} icon={createUserLocationIcon()} interactive={false} />
      )}

      {pins.map((pin) => {
        const isSelected = selectedPin?.id === pin.id;
        return (
          <Marker
            key={pin.id}
            position={[pin.latitude, pin.longitude]}
            icon={createJogGingPinIcon(pin.pin_category, pin.is_open_now, isSelected)}
            eventHandlers={{
              click: () => onSelectPin(pin),
            }}
          />
        );
      })}

      {selectedPin && (
        <Circle
          center={[selectedPin.latitude, selectedPin.longitude]}
          radius={CHECKOUT_RADIUS_METERS}
          pathOptions={{
            color: userInSelectedRadius ? "#10B981" : "#0EA5E9",
            fillColor: userInSelectedRadius ? "#10B981" : "#0EA5E9",
            fillOpacity: userInSelectedRadius ? 0.2 : 0.12,
            weight: 2,
            dashArray: userInSelectedRadius ? undefined : "6 6",
          }}
        />
      )}
    </MapContainer>
  );
}
