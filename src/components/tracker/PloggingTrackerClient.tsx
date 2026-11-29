"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  CloudUpload,
  Flame,
  Lock,
  MapPin,
  Pause,
  Play,
  PlayCircle,
  Radio,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { MapDropOffPin } from "@/actions/map";
import { submitPloggingSession, type SubmittedSessionResult } from "@/actions/plogging";
import { CheckOutModal } from "@/components/tracker/CheckOutModal";
import { PloggingFlowSimulationDialog } from "@/components/tracker/PloggingFlowSimulationDialog";
import { SharePosterModal, type SharePosterData } from "@/components/tracker/SharePosterModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDuration, formatNumberId, formatPace } from "@/lib/formatters";
import {
  CHECKOUT_RADIUS_METERS,
  checkPassedHotspot,
  distanceKm,
  distanceMeters,
  type LngLat,
} from "@/lib/geo";
import {
  listOfflineQrSessions,
  removeOfflineQrSession,
  type OfflineQrSessionPayload,
} from "@/lib/offline-queue";
import { cn } from "@/lib/utils";
import type { Database } from "@/types/database.types";

const LiveTrackerLeaflet = dynamic(() => import("@/components/tracker/LiveTrackerLeaflet"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

type EventRow = Database["public"]["Tables"]["events"]["Row"];

interface PloggingTrackerClientProps {
  pins: MapDropOffPin[];
  events: EventRow[];
  hasVest: boolean;
}

export function PloggingTrackerClient({
  pins,
  events,
  hasVest,
}: PloggingTrackerClientProps) {
  const searchParams = useSearchParams();
  const initialPinId = searchParams.get("pin");

  const [mode, setMode] = useState<"mandiri" | "event">("mandiri");
  const [selectedEventId, setSelectedEventId] = useState<string>(events[0]?.id ?? "");
  const [status, setStatus] = useState<"idle" | "running" | "paused">("idle");
  const [durationSec, setDurationSec] = useState(0);
  const [distanceTotalKm, setDistanceTotalKm] = useState(0);
  const [routeLatLngs, setRouteLatLngs] = useState<[number, number][]>([]);
  const [userPosition, setUserPosition] = useState<[number, number] | null>(null);
  const [gpsQuality, setGpsQuality] = useState<"searching" | "locked" | "error">("searching");
  const [manualSelectedPinId, setManualSelectedPinId] = useState<string | null>(initialPinId);
  const [passedHotspot, setPassedHotspot] = useState<MapDropOffPin | null>(null);

  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [simulationOpen, setSimulationOpen] = useState(false);
  const [posterData, setPosterData] = useState<SharePosterData | null>(null);
  const [posterOpen, setPosterOpen] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQrSessionPayload[]>([]);
  const [syncingQueue, setSyncingQueue] = useState(false);

  const watchIdRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const activeHotspots = useMemo(
    () => pins.filter((p) => p.pin_category === "wild_hotspot" && p.is_active),
    [pins],
  );

  const openDropOffPins = useMemo(
    () => pins.filter((p) => p.pin_category !== "wild_hotspot" && p.is_open_now),
    [pins],
  );

  // Determine nearest open pin (or chosen pin / event finish pin)
  const { targetPin, targetDistanceM } = useMemo(() => {
    if (mode === "event" && selectedEventId) {
      const ev = events.find((e) => e.id === selectedEventId);
      const evPin = ev?.drop_off_id
        ? openDropOffPins.find((p) => p.id === ev.drop_off_id)
        : null;
      if (evPin) {
        const dist = userPosition
          ? Math.round(
              distanceMeters([userPosition[1], userPosition[0]], [evPin.longitude, evPin.latitude]),
            )
          : null;
        return { targetPin: evPin, targetDistanceM: dist };
      }
    }

    if (manualSelectedPinId) {
      const chosen = openDropOffPins.find((p) => p.id === manualSelectedPinId);
      if (chosen) {
        const dist = userPosition
          ? Math.round(
              distanceMeters(
                [userPosition[1], userPosition[0]],
                [chosen.longitude, chosen.latitude],
              ),
            )
          : null;
        return { targetPin: chosen, targetDistanceM: dist };
      }
    }

    if (!userPosition || openDropOffPins.length === 0) {
      return { targetPin: openDropOffPins[0] ?? null, targetDistanceM: null };
    }

    let best: MapDropOffPin | null = null;
    let bestDist = Infinity;
    for (const pin of openDropOffPins) {
      const d = distanceMeters([userPosition[1], userPosition[0]], [pin.longitude, pin.latitude]);
      if (d < bestDist) {
        bestDist = d;
        best = pin;
      }
    }
    return { targetPin: best, targetDistanceM: best ? Math.round(bestDist) : null };
  }, [mode, selectedEventId, events, openDropOffPins, manualSelectedPinId, userPosition]);

  const isWithinGeofence =
    targetPin !== null &&
    targetDistanceM !== null &&
    targetDistanceM <= CHECKOUT_RADIUS_METERS;

  const refreshQueue = useCallback(async () => {
    const items = await listOfflineQrSessions();
    setOfflineQueue(items);
  }, []);

  const syncOfflineQueue = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    const items = await listOfflineQrSessions();
    if (items.length === 0) return;

    setSyncingQueue(true);
    let synced = 0;
    for (const item of items) {
      const res = await submitPloggingSession({
        dropOffId: item.dropOffId,
        submissionChannel: item.submissionChannel,
        distanceKm: item.distanceKm,
        durationSec: item.durationSec,
        routePolyline: item.routePolyline,
        wasteCategory: item.wasteCategory,
        wasteSize: item.wasteSize,
        weightKg: item.weightKg,
        qrReceiptCode: item.qrReceiptCode,
        eventId: item.eventId,
        passedHotspotId: item.passedHotspotId,
        linerFillPercent: item.linerFillPercent,
        userLat: item.userLat,
        userLng: item.userLng,
      });
      if (!res.error) {
        await removeOfflineQrSession(item.id);
        synced += 1;
      }
    }
    setSyncingQueue(false);
    await refreshQueue();
    if (synced > 0) {
      toast.success(`${synced} kuitansi QR luring berhasil disinkronkan.`);
    }
  }, [refreshQueue]);

  useEffect(() => {
    void refreshQueue();
    const handleOnline = () => void syncOfflineQueue();
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [refreshQueue, syncOfflineQueue]);

  // Stopwatch timer
  useEffect(() => {
    if (status !== "running") return;
    const timer = window.setInterval(() => {
      setDurationSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  // Screen Wake Lock while running
  useEffect(() => {
    const requestWake = async () => {
      try {
        if ("wakeLock" in navigator) {
          wakeLockRef.current = await navigator.wakeLock.request("screen");
        }
      } catch {
        // unsupported or denied
      }
    };

    const releaseWake = async () => {
      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // ignore
        }
        wakeLockRef.current = null;
      }
    };

    if (status === "running") {
      void requestWake();
    } else {
      void releaseWake();
    }

    return () => {
      void releaseWake();
    };
  }, [status]);

  // Continuous GPS watchPosition
  useEffect(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsQuality("error");
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const nextLatLng: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        setUserPosition(nextLatLng);
        setGpsQuality("locked");

        if (status === "running") {
          setRouteLatLngs((prev) => {
            if (prev.length === 0) return [nextLatLng];
            const last = prev[prev.length - 1];
            const segKm = distanceKm([last[1], last[0]], [nextLatLng[1], nextLatLng[0]]);
            if (segKm < 0.005 || segKm > 0.5) return prev; // filter GPS jitter
            setDistanceTotalKm((d) => Number((d + segKm).toFixed(3)));
            const updated = [...prev, nextLatLng];

            // Hotspot 50m detection
            if (!passedHotspot && activeHotspots.length > 0) {
              const lngLatRoute: LngLat[] = updated.map(([lat, lng]) => [lng, lat]);
              for (const hs of activeHotspots) {
                if (checkPassedHotspot(lngLatRoute, [hs.longitude, hs.latitude])) {
                  setPassedHotspot(hs);
                  toast.success(`Bonus Hotspot 1,5x aktif! Anda melewati ${hs.name}.`);
                  break;
                }
              }
            }

            return updated;
          });
        }
      },
      () => {
        setGpsQuality("error");
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [status, activeHotspots, passedHotspot]);

  const handleResetSession = () => {
    setStatus("idle");
    setDurationSec(0);
    setDistanceTotalKm(0);
    setRouteLatLngs([]);
    setPassedHotspot(null);
    setCancelDialogOpen(false);
    toast.info("Sesi plogging dibatalkan.");
  };

  // Dev-only indoor simulation helper (strictly NODE_ENV === 'development' per design.md)
  const handleDevSimulateArrival = () => {
    if (!targetPin) return;
    const startPt: [number, number] = [targetPin.latitude - 0.012, targetPin.longitude - 0.009];
    const midPt: [number, number] = [targetPin.latitude - 0.006, targetPin.longitude - 0.003];
    const endPt: [number, number] = [targetPin.latitude, targetPin.longitude];
    setUserPosition(endPt);
    setGpsQuality("locked");
    setRouteLatLngs([startPt, midPt, endPt]);
    setDistanceTotalKm(2.4);
    setDurationSec((prev) => Math.max(prev, 920));
    setStatus("paused");
    toast.info(`Mode uji indoor: posisi disimulasikan di radius 50m ${targetPin.name}.`);
  };

  const serializedPolyline = useMemo(() => {
    if (routeLatLngs.length >= 2) {
      return JSON.stringify(routeLatLngs);
    }
    if (userPosition) {
      return JSON.stringify([userPosition, userPosition]);
    }
    return JSON.stringify([
      [-7.7956, 110.3695],
      [-7.7956, 110.3695],
    ]);
  }, [routeLatLngs, userPosition]);

  const handleSessionSubmitted = (result: SubmittedSessionResult) => {
    setPosterData({
      pointsEarned: result.points_earned,
      distanceKm: Number(result.distance_km),
      weightKg: Number(result.estimated_weight_kg),
      co2ReducedKg: Number(result.co2_reduced_kg),
      dropOffName: targetPin?.name ?? "Titik Drop-Off DIY",
      routeLatLngs,
      dateIso: result.created_at,
      hasVest,
      passedHotspot: Boolean(passedHotspot),
    });
    setPosterOpen(true);
    setStatus("idle");
    setDurationSec(0);
    setDistanceTotalKm(0);
    setRouteLatLngs([]);
    setPassedHotspot(null);
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col bg-white">
      {/* Header Mode & GPS Status */}
      <header className="z-20 space-y-2.5 border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-base font-extrabold text-slate-900">Live Plogging Tracker</h1>
          <Badge
            variant={
              gpsQuality === "locked" ? "default" : gpsQuality === "error" ? "amber" : "slate"
            }
          >
            <Radio className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
            {gpsQuality === "locked"
              ? "GPS Terkunci"
              : gpsQuality === "error"
                ? "GPS Terbatas"
                : "Mencari GPS"}
          </Badge>
        </div>

        {/* Mode Toggle */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            aria-pressed={mode === "mandiri"}
            onClick={() => setMode("mandiri")}
            className={cn(
              "h-9 rounded-lg text-xs font-bold transition-colors",
              mode === "mandiri"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-900",
            )}
          >
            Mode Mandiri
          </button>
          <button
            type="button"
            aria-pressed={mode === "event"}
            onClick={() => setMode("event")}
            className={cn(
              "h-9 rounded-lg text-xs font-bold transition-colors",
              mode === "event"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-900",
            )}
          >
            Mode Event Resmi
          </button>
        </div>

        {mode === "event" && (
          <Select value={selectedEventId} onValueChange={setSelectedEventId}>
            <SelectTrigger aria-label="Pilih event resmi">
              <SelectValue placeholder="Pilih event resmi aktif" />
            </SelectTrigger>
            <SelectContent>
              {events.length === 0 ? (
                <SelectItem value="none" disabled>
                  Belum ada Official Event aktif
                </SelectItem>
              ) : (
                events.map((ev) => (
                  <SelectItem key={ev.id} value={ev.id}>
                    {ev.title} ({ev.district_area})
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        )}

        {/* Active Hotspot Bonus or Offline Queue Strip */}
        {passedHotspot && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
            <Flame className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            <span>Bonus Hotspot 1,5x Aktif ({passedHotspot.name})</span>
          </div>
        )}

        {offlineQueue.length > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <span className="font-semibold tabular-nums">
              {offlineQueue.length} kuitansi QR luring menunggu sinkronisasi
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void syncOfflineQueue()}
              disabled={syncingQueue}
            >
              <CloudUpload className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>{syncingQueue ? "Sinkron..." : "Sinkron"}</span>
            </Button>
          </div>
        )}
      </header>

      {/* Live Map */}
      <div className="relative h-64 w-full border-b border-slate-200 sm:h-72">
        <LiveTrackerLeaflet
          routeLatLngs={routeLatLngs}
          userPosition={userPosition}
          pins={pins}
          nearestOpenPin={targetPin}
          isWithinGeofence={isWithinGeofence}
          onSelectPin={(pin) => {
            if (pin.pin_category !== "wild_hotspot" && pin.is_open_now) {
              setManualSelectedPinId(pin.id);
              toast.info(`Target setor: ${pin.name}`);
            }
          }}
        />
      </div>

      {/* Metrics & Controls Panel */}
      <div className="flex flex-1 flex-col justify-between space-y-4 bg-white p-4">
        {/* 3-Column Metrics */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
            <p className="text-[11px] font-semibold text-slate-500">Durasi</p>
            <p className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
              {formatDuration(durationSec)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
            <p className="text-[11px] font-semibold text-slate-500">Jarak (km)</p>
            <p className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
              {formatNumberId(distanceTotalKm, 2)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
            <p className="text-[11px] font-semibold text-slate-500">Pace (/km)</p>
            <p className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
              {formatPace(durationSec, distanceTotalKm)}
            </p>
          </div>
        </div>

        {/* Target Drop-Off Geofence Status */}
        <div
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-xs",
            isWithinGeofence
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-slate-200 bg-slate-50 text-slate-700",
          )}
        >
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-bold">
              {isWithinGeofence ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" strokeWidth={2} aria-hidden="true" />
              ) : (
                <MapPin className="h-4 w-4 text-sky-600 shrink-0" strokeWidth={2} aria-hidden="true" />
              )}
              <span className="truncate">
                {targetPin ? targetPin.name : "Tidak ada titik drop-off buka"}
              </span>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              {isWithinGeofence
                ? "Anda berada di dalam radius 50m. Siap setor sampah."
                : targetDistanceM !== null
                  ? `Jarak ke titik: ${targetDistanceM < 1000 ? `${targetDistanceM} m` : `${(targetDistanceM / 1000).toFixed(2)} km`} (butuh ≤ 50 m)`
                  : "Aktifkan GPS dan dekati pin buka dalam radius 50 m"}
            </p>
          </div>
        </div>

        {/* Action Controls (Sweaty-Finger Ergonomics >= 48px) */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            {status === "running" ? (
              <Button variant="outline" size="lg" onClick={() => setStatus("paused")}>
                <Pause className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>Jeda</span>
              </Button>
            ) : (
              <Button
                variant={status === "paused" ? "secondary" : "default"}
                size="lg"
                onClick={() => setStatus("running")}
              >
                <Play className="h-4 w-4 fill-current" strokeWidth={2} aria-hidden="true" />
                <span>{status === "paused" ? "Lanjut" : "Mulai Lari"}</span>
              </Button>
            )}

            <Button
              variant="outline"
              size="lg"
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
              disabled={status === "idle" && durationSec === 0}
              onClick={() => setCancelDialogOpen(true)}
            >
              <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Batalkan Sesi</span>
            </Button>
          </div>

          <Button
            size="lg"
            className="w-full"
            disabled={!isWithinGeofence}
            onClick={() => setCheckoutOpen(true)}
          >
            {!isWithinGeofence && <Lock className="h-4 w-4" strokeWidth={2} aria-hidden="true" />}
            <span>Selesai &amp; Setor Sampah</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="w-full text-xs font-semibold text-slate-500 hover:text-emerald-700"
            onClick={() => setSimulationOpen(true)}
          >
            <PlayCircle className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} aria-hidden="true" />
            <span>Lihat simulasi alur setor &amp; poin</span>
          </Button>

          {process.env.NODE_ENV === "development" && targetPin && !isWithinGeofence && (
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-xs text-slate-500"
              onClick={handleDevSimulateArrival}
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>[Dev Indoor Test] Simulasikan tiba ≤ 50m di {targetPin.name}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Cancel Confirmation Dialog */}
      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Batalkan Sesi Plogging?</DialogTitle>
            <DialogDescription>
              Durasi ({formatDuration(durationSec)}) dan jarak ({formatNumberId(distanceTotalKm, 2)}{" "}
              km) pada sesi ini akan dihapus dan tidak dapat dipulihkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelDialogOpen(false)}>
              Lanjutkan Sesi
            </Button>
            <Button variant="destructive" onClick={handleResetSession}>
              Ya, Batalkan Sesi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dual-Channel Check-Out Modal */}
      <CheckOutModal
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        targetPin={targetPin}
        distanceKm={distanceTotalKm}
        durationSec={durationSec}
        routePolyline={serializedPolyline}
        hasVest={hasVest}
        passedHotspotId={passedHotspot?.id ?? null}
        eventId={mode === "event" && selectedEventId ? selectedEventId : null}
        userPosition={userPosition}
        onSubmitted={handleSessionSubmitted}
        onQueuedOffline={() => void refreshQueue()}
      />

      {/* Share Poster 1080x1920 Modal */}
      <SharePosterModal open={posterOpen} onOpenChange={setPosterOpen} data={posterData} />

      {/* Interactive Flow Simulation Dialog */}
      <PloggingFlowSimulationDialog open={simulationOpen} onOpenChange={setSimulationOpen} />
    </div>
  );
}
