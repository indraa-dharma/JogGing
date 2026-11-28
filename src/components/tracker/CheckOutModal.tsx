"use client";

import { useMemo, useState, useTransition } from "react";
import { AlertTriangle, Cpu, Flame, Loader2, ShieldCheck, WifiOff } from "lucide-react";
import { toast } from "sonner";
import type { MapDropOffPin } from "@/actions/map";
import { submitPloggingSession, uploadProofPhoto, type SubmittedSessionResult } from "@/actions/plogging";
import { LiveCameraWatermark } from "@/components/tracker/LiveCameraWatermark";
import { QrScannerPanel, type ParsedQrData } from "@/components/tracker/QrScannerPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  calculateSessionImpact,
  WASTE_SIZE_WEIGHT_KG,
  type WasteCategory,
} from "@/lib/calculators";
import { formatNumberId } from "@/lib/formatters";
import { enqueueOfflineQrSession } from "@/lib/offline-queue";
import { cn } from "@/lib/utils";

type ManualWasteSize = "small" | "medium" | "full";

const SIZE_OPTIONS: Array<{ value: ManualWasteSize; label: string; weightLabel: string }> = [
  { value: "small", label: "Kecil", weightLabel: "0,3 kg" },
  { value: "medium", label: "Sedang", weightLabel: "0,7 kg" },
  { value: "full", label: "Penuh", weightLabel: "1,5 kg" },
];

interface CheckOutModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetPin: MapDropOffPin | null;
  distanceKm: number;
  durationSec: number;
  routePolyline: string;
  hasVest: boolean;
  passedHotspotId: string | null;
  eventId: string | null;
  userPosition: [number, number] | null;
  onSubmitted: (result: SubmittedSessionResult) => void;
  onQueuedOffline: () => void;
}

export function CheckOutModal({
  open,
  onOpenChange,
  targetPin,
  distanceKm,
  durationSec,
  routePolyline,
  hasVest,
  passedHotspotId,
  eventId,
  userPosition,
  onSubmitted,
  onQueuedOffline,
}: CheckOutModalProps) {
  const isSmartDropbox = targetPin?.pin_category === "smart_dropbox";
  const isEventTemp = targetPin?.pin_category === "event_temp";
  const isPetOnly =
    targetPin?.pin_category === "smart_dropbox" ||
    targetPin?.pin_category === "mitra_kafe" ||
    targetPin?.accepted_waste === "pet_only";

  const [eventModeTab, setEventModeTab] = useState<"event_master_qr" | "partner_photo">(
    "event_master_qr",
  );
  const [wasteSize, setWasteSize] = useState<ManualWasteSize>("medium");
  const [wasteCategory, setWasteCategory] = useState<WasteCategory>("pet_plastic");
  const [qrData, setQrData] = useState<ParsedQrData | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const resolvedCategory: WasteCategory = isPetOnly ? "pet_plastic" : wasteCategory;
  const resolvedChannel: "iot_qr" | "partner_photo" | "event_master_qr" = isSmartDropbox
    ? "iot_qr"
    : isEventTemp
      ? eventModeTab
      : "partner_photo";

  const resolvedWeightKg =
    resolvedChannel === "iot_qr"
      ? qrData?.weightKg ?? 0.5
      : WASTE_SIZE_WEIGHT_KG[wasteSize];

  const impact = useMemo(
    () =>
      calculateSessionImpact({
        distanceKm,
        weightKg: resolvedWeightKg,
        wasteCategory: resolvedCategory,
        hasVest,
        passedHotspot: Boolean(passedHotspotId),
      }),
    [distanceKm, resolvedWeightKg, resolvedCategory, hasVest, passedHotspotId],
  );

  const handleSaveOfflineQueue = async () => {
    if (!targetPin || !qrData?.qrReceiptCode) {
      toast.error("Pindai atau masukkan kode QR terlebih dahulu.");
      return;
    }
    try {
      await enqueueOfflineQrSession({
        dropOffId: targetPin.id,
        dropOffName: targetPin.name,
        submissionChannel: resolvedChannel === "event_master_qr" ? "event_master_qr" : "iot_qr",
        distanceKm,
        durationSec,
        routePolyline,
        wasteCategory: resolvedCategory,
        wasteSize: resolvedChannel === "iot_qr" ? "iot_exact" : wasteSize,
        weightKg: resolvedWeightKg,
        qrReceiptCode: qrData.qrReceiptCode,
        eventId: eventId ?? undefined,
        passedHotspotId: passedHotspotId ?? undefined,
        linerFillPercent: qrData.linerFillPercent,
        userLat: userPosition?.[0],
        userLng: userPosition?.[1],
      });
      toast.success("Kuitansi QR disimpan ke antrean luring IndexedDB. Akan disinkronkan saat daring.");
      onQueuedOffline();
      onOpenChange(false);
    } catch {
      toast.error("Gagal menyimpan ke antrean lokal IndexedDB.");
    }
  };

  const handleSubmit = () => {
    if (!targetPin) return;

    if (resolvedChannel === "partner_photo" && !capturedFile) {
      toast.error("Ambil foto bukti watermark terlebih dahulu.");
      return;
    }

    if (
      (resolvedChannel === "iot_qr" || resolvedChannel === "event_master_qr") &&
      !qrData?.qrReceiptCode
    ) {
      toast.error("Pindai atau masukkan kode QR terlebih dahulu.");
      return;
    }

    // Store-and-Forward automatic fallback when offline on QR channels
    if (
      typeof navigator !== "undefined" &&
      !navigator.onLine &&
      (resolvedChannel === "iot_qr" || resolvedChannel === "event_master_qr")
    ) {
      void handleSaveOfflineQueue();
      return;
    }

    startTransition(async () => {
      let proofPhotoUrl: string | undefined;

      if (resolvedChannel === "partner_photo" && capturedFile) {
        const fd = new FormData();
        fd.append("file", capturedFile);
        const uploadRes = await uploadProofPhoto(fd);
        if (uploadRes.error || !uploadRes.data) {
          toast.error(uploadRes.error ?? "Gagal mengunggah foto bukti.");
          return;
        }
        proofPhotoUrl = uploadRes.data.path;
      }

      const res = await submitPloggingSession({
        dropOffId: targetPin.id,
        submissionChannel: resolvedChannel,
        distanceKm,
        durationSec,
        routePolyline,
        wasteCategory: resolvedCategory,
        wasteSize: resolvedChannel === "iot_qr" ? "iot_exact" : wasteSize,
        weightKg: resolvedWeightKg,
        qrReceiptCode: qrData?.qrReceiptCode,
        proofPhotoUrl,
        eventId: eventId ?? undefined,
        passedHotspotId: passedHotspotId ?? undefined,
        linerFillPercent: qrData?.linerFillPercent,
        userLat: userPosition?.[0],
        userLng: userPosition?.[1],
      });

      if (res.error || !res.data) {
        toast.error(res.error ?? "Gagal menyetor sesi plogging.");
        return;
      }

      toast.success(`Setoran berhasil! +${formatNumberId(res.data.points_earned)} EcoPoints.`);
      onSubmitted(res.data);
      onOpenChange(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Verifikasi Setor Sampah</DialogTitle>
          <DialogDescription>
            {targetPin
              ? `Titik setor: ${targetPin.name}`
              : "Pilih titik drop-off aktif dalam radius 50 meter."}
          </DialogDescription>
        </DialogHeader>

        {targetPin && (
          <div className="space-y-4">
            {/* Verification Channel Area */}
            {isSmartDropbox ? (
              <div className="space-y-2">
                <Badge variant="teal">
                  <Cpu className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  Kanal A • Smart IoT Drop-Box (PET Bersih)
                </Badge>
                <QrScannerPanel mode="iot_qr" value={qrData} onDetected={setQrData} />
              </div>
            ) : isEventTemp ? (
              <Tabs
                value={eventModeTab}
                onValueChange={(v) => setEventModeTab(v as "event_master_qr" | "partner_photo")}
              >
                <TabsList>
                  <TabsTrigger value="event_master_qr">Scan QR Event Master</TabsTrigger>
                  <TabsTrigger value="partner_photo">Foto Bukti</TabsTrigger>
                </TabsList>
                <TabsContent value="event_master_qr">
                  <QrScannerPanel mode="event_master_qr" value={qrData} onDetected={setQrData} />
                </TabsContent>
                <TabsContent value="partner_photo">
                  <LiveCameraWatermark
                    locationName={targetPin.name}
                    latitude={userPosition?.[0] ?? targetPin.latitude}
                    longitude={userPosition?.[1] ?? targetPin.longitude}
                    capturedPreviewUrl={capturedPreview}
                    onCapture={(file, url) => {
                      setCapturedFile(file);
                      setCapturedPreview(url);
                    }}
                    onRetake={() => {
                      setCapturedFile(null);
                      setCapturedPreview(null);
                    }}
                  />
                </TabsContent>
              </Tabs>
            ) : (
              <LiveCameraWatermark
                locationName={targetPin.name}
                latitude={userPosition?.[0] ?? targetPin.latitude}
                longitude={userPosition?.[1] ?? targetPin.longitude}
                capturedPreviewUrl={capturedPreview}
                onCapture={(file, url) => {
                  setCapturedFile(file);
                  setCapturedPreview(url);
                }}
                onRetake={() => {
                  setCapturedFile(null);
                  setCapturedPreview(null);
                }}
              />
            )}

            {/* Waste Size Picker (for partner_photo and event_master_qr) */}
            {!isSmartDropbox && (
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-slate-800">Ukuran Beban Sampah</p>
                <div className="grid grid-cols-3 gap-2">
                  {SIZE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={wasteSize === opt.value}
                      onClick={() => setWasteSize(opt.value)}
                      className={cn(
                        "rounded-xl border px-2 py-2.5 text-center transition-colors",
                        wasteSize === opt.value
                          ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                      )}
                    >
                      <p className="text-xs font-bold">{opt.label}</p>
                      <p className="text-[11px] font-medium text-slate-500 tabular-nums">
                        {opt.weightLabel}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Waste Category Picker */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-800">Kategori Sampah Dominan</p>
                {isPetOnly && <Badge variant="sky">Khusus Botol PET Bersih</Badge>}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={resolvedCategory === "pet_plastic"}
                  onClick={() => setWasteCategory("pet_plastic")}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-colors",
                    resolvedCategory === "pet_plastic"
                      ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                  )}
                >
                  <p className="text-xs font-bold">Plastik PET</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">500 poin/kg • 1,5 kg CO2e</p>
                </button>

                <button
                  type="button"
                  disabled={isPetOnly}
                  aria-pressed={resolvedCategory === "mixed_residue"}
                  onClick={() => setWasteCategory("mixed_residue")}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-colors disabled:opacity-45",
                    resolvedCategory === "mixed_residue"
                      ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                  )}
                >
                  <p className="text-xs font-bold">Campuran / Residu</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">200 poin/kg • 0,5 kg CO2e</p>
                </button>
              </div>
            </div>

            {/* EcoPoints & CO2e Preview */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Estimasi EcoPoints</span>
                <span className="text-xl font-extrabold text-emerald-600 tabular-nums">
                  +{formatNumberId(impact.pointsEarned)} poin
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 tabular-nums">
                <span>Berat: {formatNumberId(resolvedWeightKg, 2)} kg</span>
                <span>•</span>
                <span>Reduksi: {formatNumberId(impact.co2ReducedKg, 2)} kg CO2e</span>
                {hasVest && (
                  <Badge variant="default" className="text-[10px]">
                    <ShieldCheck className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                    Vest 1,1x
                  </Badge>
                )}
                {passedHotspotId && (
                  <Badge variant="red" className="text-[10px]">
                    <Flame className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                    Hotspot 1,5x
                  </Badge>
                )}
              </div>
            </div>

            {/* GPS Pedometer Lock Warning */}
            {impact.pedometerCapped && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" strokeWidth={2} aria-hidden="true" />
                <p>
                  <strong>GPS Pedometer Lock aktif:</strong> Batas klaim poin maksimal 500 g/km
                  (jarak terekam {formatNumberId(distanceKm, 2)} km, berat sah{" "}
                  {formatNumberId(impact.eligibleWeightKg, 2)} kg). Kelebihan berat tetap tercatat
                  sebagai donasi lingkungan dan reduksi CO2e.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Button size="lg" className="w-full" onClick={handleSubmit} disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{isPending ? "Memverifikasi Setoran..." : "Kirim Setoran Terverifikasi"}</span>
              </Button>

              {(resolvedChannel === "iot_qr" || resolvedChannel === "event_master_qr") && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => void handleSaveOfflineQueue()}
                  disabled={isPending}
                >
                  <WifiOff className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>Simpan ke Antrean Luring (IndexedDB)</span>
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
