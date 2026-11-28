"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Clock,
  Cpu,
  Crosshair,
  ExternalLink,
  Flame,
  Info,
  Lock,
  MapPin,
  Navigation,
  Phone,
  Recycle,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { getActiveMapPins, type MapDropOffPin } from "@/actions/map";
import { JogGingLogo } from "@/components/shared/JogGingLogo";
import { ErrorState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatOpenDays,
  formatTimeShort,
  getGoogleMapsDirectionsUrl,
  PIN_CATEGORY_META,
  type PinCategory,
} from "@/lib/formatters";
import { distanceMeters } from "@/lib/geo";
import { cn } from "@/lib/utils";

const DropOffLeafletCanvas = dynamic(() => import("@/components/map/DropOffLeafletCanvas"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

const RADIUS_OPTIONS: Array<{ label: string; value: 0 | 1 | 3 | 5 }> = [
  { label: "Semua", value: 0 },
  { label: "1 km", value: 1 },
  { label: "3 km", value: 3 },
  { label: "5 km", value: 5 },
];

const CATEGORY_FILTERS: Array<{ label: string; value: "ALL" | PinCategory }> = [
  { label: "Semua Pin", value: "ALL" },
  { label: "Smart IoT", value: "smart_dropbox" },
  { label: "Bank Sampah", value: "bank_sampah" },
  { label: "Mitra Kafe", value: "mitra_kafe" },
  { label: "Depo Pemkot", value: "depo_pemkot" },
  { label: "Event", value: "event_temp" },
  { label: "Hotspot 1,5x", value: "wild_hotspot" },
];

export function DropOffMapView({ initialPins }: { initialPins: MapDropOffPin[] }) {
  const [pins, setPins] = useState<MapDropOffPin[]>(initialPins);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [radiusKm, setRadiusKm] = useState<0 | 1 | 3 | 5>(0);
  const [category, setCategory] = useState<"ALL" | PinCategory>("ALL");
  const [userPosition, setUserPosition] = useState<[number, number] | null>(null);
  const [focusCoords, setFocusCoords] = useState<[number, number] | null>(null);
  const [selectedPin, setSelectedPin] = useState<MapDropOffPin | null>(null);

  const requestGps = useCallback((notify = false) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      if (notify) toast.error("Perangkat tidak mendukung GPS.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        setUserPosition(coords);
        setFocusCoords(coords);
        if (notify) toast.success("Lokasi GPS Anda diperbarui.");
      },
      () => {
        if (notify) toast.info("Izin lokasi belum aktif. Menampilkan pusat Yogyakarta.");
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, []);

  useEffect(() => {
    requestGps(false);
  }, [requestGps]);

  const reloadPins = async () => {
    setLoading(true);
    setError(null);
    const res = await getActiveMapPins(
      userPosition
        ? { userLat: userPosition[0], userLng: userPosition[1] }
        : {},
    );
    setLoading(false);
    if (res.error) {
      setError(res.error);
      toast.error(res.error);
      return;
    }
    setPins(res.data ?? []);
  };

  const visiblePins = useMemo(() => {
    return pins
      .map((pin) => {
        if (!userPosition) return pin;
        const distM = Math.round(
          distanceMeters([userPosition[1], userPosition[0]], [pin.longitude, pin.latitude]),
        );
        return {
          ...pin,
          distance_m: distM,
          distance_km: Number((distM / 1000).toFixed(2)),
        };
      })
      .filter((pin) => {
        if (category !== "ALL" && pin.pin_category !== category) return false;
        if (radiusKm > 0 && pin.distance_m !== null && pin.distance_m > radiusKm * 1000) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (a.distance_m ?? 999999) - (b.distance_m ?? 999999));
  }, [pins, userPosition, category, radiusKm]);

  const selectedMeta = selectedPin
    ? PIN_CATEGORY_META[(selectedPin.pin_category as PinCategory) ?? "bank_sampah"] ??
      PIN_CATEGORY_META.bank_sampah
    : null;

  const isPetOnlyPin =
    selectedPin?.pin_category === "smart_dropbox" ||
    selectedPin?.pin_category === "mitra_kafe" ||
    selectedPin?.accepted_waste === "pet_only";

  const canDepositHere =
    selectedPin !== null &&
    selectedPin.pin_category !== "wild_hotspot" &&
    selectedPin.is_open_now;

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col bg-white">
      {/* Top Bar */}
      <header className="z-20 space-y-2.5 border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <JogGingLogo size="sm" />
            <div>
              <h1 className="text-base font-extrabold leading-tight text-slate-900">
                Peta Drop-Off DIY
              </h1>
              <p className="text-[11px] font-medium text-slate-500 tabular-nums">
                {visiblePins.length} titik ditampilkan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Muat ulang titik peta"
              onClick={reloadPins}
              disabled={loading}
            >
              <RefreshCw
                className={cn("h-4 w-4", loading && "animate-spin")}
                strokeWidth={2}
                aria-hidden="true"
              />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Pusatkan ke lokasi GPS saya"
              onClick={() => requestGps(true)}
            >
              <Crosshair className="h-4 w-4 text-sky-600" strokeWidth={2} aria-hidden="true" />
            </Button>
          </div>
        </div>

        {/* Radius Pills */}
        <div className="flex items-center gap-1.5" role="group" aria-label="Filter radius pencarian">
          {RADIUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={radiusKm === opt.value}
              onClick={() => {
                if (opt.value > 0 && !userPosition) {
                  requestGps(true);
                }
                setRadiusKm(opt.value);
              }}
              className={cn(
                "h-8 flex-1 rounded-lg border text-xs font-semibold transition-colors",
                radiusKm === opt.value
                  ? "border-emerald-500 bg-emerald-500 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Category Filter Strip */}
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {CATEGORY_FILTERS.map((f) => {
            const active = category === f.value;
            return (
              <button
                key={f.value}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(f.value)}
                className={cn(
                  "shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors",
                  active
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Map Canvas */}
      <div className="relative flex-1">
        {error ? (
          <div className="p-4">
            <ErrorState message={error} onRetry={reloadPins} />
          </div>
        ) : (
          <DropOffLeafletCanvas
            pins={visiblePins}
            userPosition={userPosition}
            selectedPin={selectedPin}
            onSelectPin={(pin) => {
              setSelectedPin(pin);
              setFocusCoords([pin.latitude, pin.longitude]);
            }}
            focusCoords={focusCoords}
          />
        )}

        {/* Quick Nearest Pin Bar */}
        {visiblePins.length > 0 && !selectedPin && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-[400]">
            <button
              type="button"
              onClick={() => {
                setSelectedPin(visiblePins[0]);
                setFocusCoords([visiblePins[0].latitude, visiblePins[0].longitude]);
              }}
              className="pointer-events-auto flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-md hover:bg-slate-50"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-emerald-700">
                  {userPosition ? "Titik Terdekat dari Anda" : "Ketuk Pin untuk Detail"}
                </p>
                <p className="truncate text-sm font-bold text-slate-900">{visiblePins[0].name}</p>
              </div>
              {visiblePins[0].distance_m !== null && (
                <Badge variant="sky" className="tabular-nums">
                  {visiblePins[0].distance_m < 1000
                    ? `${visiblePins[0].distance_m} m`
                    : `${visiblePins[0].distance_km} km`}
                </Badge>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Bottom Sheet Pin Detail */}
      <Sheet open={selectedPin !== null} onOpenChange={(open) => !open && setSelectedPin(null)}>
        <SheetContent side="bottom">
          {selectedPin && selectedMeta && (
            <div className="space-y-4">
              <SheetHeader>
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedPin.pin_category === "wild_hotspot" ? (
                    <Badge variant="red">
                      <Flame className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                      Bonus 1,5x Poin
                    </Badge>
                  ) : selectedPin.is_open_now ? (
                    <Badge variant="emeraldSolid">BUKA</Badge>
                  ) : (
                    <Badge variant="slate">
                      <Lock className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                      TUTUP
                    </Badge>
                  )}

                  {selectedPin.pin_category === "smart_dropbox" ? (
                    <Badge variant="teal">
                      <Cpu className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                      24 Jam • IoT
                    </Badge>
                  ) : (
                    <Badge variant="outline">{selectedMeta.label}</Badge>
                  )}
                </div>

                <SheetTitle className="mt-1.5 text-lg">{selectedPin.name}</SheetTitle>
                <SheetDescription>
                  {selectedPin.address ?? "Wilayah Daerah Istimewa Yogyakarta"}
                </SheetDescription>
              </SheetHeader>

              {isPetOnlyPin && (
                <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-bold text-sky-900">
                  <Recycle className="h-4 w-4 shrink-0 text-sky-600" strokeWidth={2} aria-hidden="true" />
                  <span>Khusus Botol PET Bersih &amp; Kering</span>
                </div>
              )}

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <Clock className="h-3.5 w-3.5 text-slate-500" strokeWidth={2} aria-hidden="true" />
                    Jadwal Operasional
                  </span>
                  <span className="font-semibold tabular-nums text-slate-700">
                    {selectedPin.pin_category === "smart_dropbox"
                      ? "24 Jam • Setiap hari"
                      : `${formatOpenDays(selectedPin.open_days)} • ${formatTimeShort(selectedPin.open_time)}-${formatTimeShort(selectedPin.close_time)} WIB`}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <MapPin className="h-3.5 w-3.5 text-slate-500" strokeWidth={2} aria-hidden="true" />
                    Wilayah / Jarak
                  </span>
                  <span className="tabular-nums text-slate-600">
                    {selectedPin.wilayah_diy ?? "DIY"}
                    {selectedPin.distance_m !== null
                      ? ` • ${selectedPin.distance_m < 1000 ? `${selectedPin.distance_m} m` : `${selectedPin.distance_km} km`}`
                      : ""}
                  </span>
                </div>

                {selectedPin.operational_notes && (
                  <div className="flex items-start gap-1.5 border-t border-slate-200 pt-2 text-slate-600">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={2} aria-hidden="true" />
                    <span>{selectedPin.operational_notes}</span>
                  </div>
                )}

                {selectedPin.contact_phone && (
                  <div className="border-t border-slate-200 pt-2">
                    <a
                      href={`tel:${selectedPin.contact_phone}`}
                      className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:underline"
                    >
                      <Phone className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                      Hubungi Titik: {selectedPin.contact_phone}
                    </a>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <Button asChild variant="outline" size="lg">
                  <a
                    href={getGoogleMapsDirectionsUrl(selectedPin.latitude, selectedPin.longitude)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Navigation className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    <span>Arahkan Rute</span>
                    <ExternalLink className="h-3.5 w-3.5 text-slate-400" strokeWidth={2} aria-hidden="true" />
                  </a>
                </Button>

                {canDepositHere ? (
                  <Button asChild size="lg">
                    <Link href={`/tracker?pin=${selectedPin.id}`}>Setor di Sini</Link>
                  </Button>
                ) : (
                  <Button size="lg" disabled>
                    {selectedPin.pin_category === "wild_hotspot"
                      ? "Zona Misi 1,5x"
                      : "Sedang Tutup"}
                  </Button>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
