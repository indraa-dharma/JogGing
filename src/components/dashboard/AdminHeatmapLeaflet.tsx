"use client";

import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import { PIN_CATEGORY_META, type PinCategory } from "@/lib/formatters";

export interface HeatmapCollectionPoint {
  id: string;
  name: string;
  pin_category: string;
  wilayah_diy: string | null;
  latitude: number;
  longitude: number;
  session_count: number;
  total_weight_kg: number;
  total_co2_kg: number;
  liner_fill_percent: number | null;
}

export interface HeatmapWildHotspot {
  id: string;
  name: string;
  wilayah_diy: string | null;
  latitude: number;
  longitude: number;
  clear_count: number;
  is_active: boolean;
  operational_notes: string | null;
}

interface AdminHeatmapLeafletProps {
  collectionPoints: HeatmapCollectionPoint[];
  wildHotspots: HeatmapWildHotspot[];
}

const JOGJA_CENTER: [number, number] = [-7.7956, 110.3695];

export default function AdminHeatmapLeaflet({
  collectionPoints,
  wildHotspots,
}: AdminHeatmapLeafletProps) {
  return (
    <MapContainer center={JOGJA_CENTER} zoom={12} scrollWheelZoom className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {collectionPoints.map((pt) => {
        const meta =
          PIN_CATEGORY_META[pt.pin_category as PinCategory] ?? PIN_CATEGORY_META.bank_sampah;
        const radius = Math.min(26, Math.max(8, 8 + pt.total_weight_kg * 1.4));
        return (
          <CircleMarker
            key={pt.id}
            center={[pt.latitude, pt.longitude]}
            radius={radius}
            pathOptions={{
              color: meta.hex,
              fillColor: meta.hex,
              fillOpacity: 0.45,
              weight: 2,
            }}
          >
            <Popup>
              <div className="space-y-1 text-xs">
                <p className="font-bold text-slate-900">{pt.name}</p>
                <p className="text-slate-600">
                  {meta.shortLabel} • {pt.wilayah_diy ?? "DIY"}
                </p>
                <p className="font-semibold text-emerald-700 tabular-nums">
                  {pt.total_weight_kg} kg ({pt.session_count} sesi) • {pt.total_co2_kg} kg CO2e
                </p>
                {pt.pin_category === "smart_dropbox" && pt.liner_fill_percent !== null && (
                  <p className="font-semibold text-teal-700 tabular-nums">
                    Isi Liner IoT: {pt.liner_fill_percent}%
                  </p>
                )}
              </div>
            </Popup>
          </CircleMarker>
        );
      })}

      {wildHotspots.map((hs) => (
        <CircleMarker
          key={hs.id}
          center={[hs.latitude, hs.longitude]}
          radius={11}
          pathOptions={{
            color: "#EF4444",
            fillColor: "#EF4444",
            fillOpacity: hs.is_active ? 0.55 : 0.25,
            weight: 2,
            dashArray: hs.is_active ? undefined : "4 4",
          }}
        >
          <Popup>
            <div className="space-y-1 text-xs">
              <p className="font-bold text-red-700">{hs.name}</p>
              <p className="text-slate-600">
                Status: {hs.is_active ? "Aktif (Pin Merah 1,5x)" : "Menunggu Moderasi"}
              </p>
              <p className="tabular-nums text-slate-500">Cleared: {hs.clear_count}/3 pelari</p>
            </div>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
