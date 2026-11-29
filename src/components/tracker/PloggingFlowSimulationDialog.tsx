"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  Flame,
  QrCode,
  ShieldCheck,
} from "lucide-react";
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
  calculateSessionImpact,
  WASTE_SIZE_WEIGHT_KG,
  type WasteCategory,
} from "@/lib/calculators";
import { formatNumberId } from "@/lib/formatters";
import { cn } from "@/lib/utils";

interface PloggingFlowSimulationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SIM_DISTANCE_KM = 2.4;

export function PloggingFlowSimulationDialog({
  open,
  onOpenChange,
}: PloggingFlowSimulationDialogProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [channel, setChannel] = useState<"partner_photo" | "iot_qr">("partner_photo");
  const [wasteSize, setWasteSize] = useState<"small" | "medium" | "full">("medium");
  const [wasteCategory, setWasteCategory] = useState<WasteCategory>("pet_plastic");
  const [simVest, setSimVest] = useState(true);
  const [simHotspot, setSimHotspot] = useState(false);

  const weightKg = channel === "iot_qr" ? 0.5 : WASTE_SIZE_WEIGHT_KG[wasteSize];
  const resolvedCategory: WasteCategory = channel === "iot_qr" ? "pet_plastic" : wasteCategory;

  const impact = useMemo(
    () =>
      calculateSessionImpact({
        distanceKm: SIM_DISTANCE_KM,
        weightKg,
        wasteCategory: resolvedCategory,
        hasVest: simVest,
        passedHotspot: simHotspot,
      }),
    [weightKg, resolvedCategory, simVest, simHotspot],
  );

  const handleOpenChange = (next: boolean) => {
    if (!next) setStep(1);
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md gap-5 p-6">
        <DialogHeader className="space-y-1">
          <p className="text-[11px] font-semibold text-slate-400 tabular-nums">
            Mode Simulasi (Data Contoh) • Langkah {step} dari 3
          </p>
          <DialogTitle className="text-base font-extrabold text-slate-900">
            {step === 1 && "Selesai Lari & Geofence 50m"}
            {step === 2 && "Verifikasi Foto / Dynamic QR"}
            {step === 3 && "Kalkulasi Poin & Pedometer Lock"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Pratinjau alur penyetoran tanpa mengubah poin atau data akun Anda.
          </DialogDescription>
        </DialogHeader>

        {/* Minimal 2px progress bar */}
        <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-200"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>

        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-slate-50/70 py-3 text-center tabular-nums">
              <div>
                <p className="text-[11px] text-slate-500">Durasi</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">15:20</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Jarak</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {formatNumberId(SIM_DISTANCE_KM, 1)} km
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Pace</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">6&apos;23&quot;</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-600">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                strokeWidth={2}
                aria-hidden="true"
              />
              <p>
                Masuk radius <strong className="text-slate-900">≤ 50 meter</strong> dari titik
                drop-off buka untuk membuka tombol <strong className="text-slate-900">Selesai &amp; Setor Sampah</strong>.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Pilih kanal simulasi</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={channel === "partner_photo"}
                  onClick={() => setChannel("partner_photo")}
                  className={cn(
                    "flex flex-col items-start rounded-xl border p-3 text-left transition-colors",
                    channel === "partner_photo"
                      ? "border-emerald-500 bg-emerald-50/60 text-slate-900"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                  )}
                >
                  <Camera className="mb-1.5 h-4 w-4 text-sky-600" strokeWidth={1.75} aria-hidden="true" />
                  <span className="text-xs font-bold">Titik Mitra</span>
                  <span className="text-[11px] text-slate-500">Foto live watermark</span>
                </button>
                <button
                  type="button"
                  aria-pressed={channel === "iot_qr"}
                  onClick={() => setChannel("iot_qr")}
                  className={cn(
                    "flex flex-col items-start rounded-xl border p-3 text-left transition-colors",
                    channel === "iot_qr"
                      ? "border-teal-600 bg-teal-50/60 text-slate-900"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                  )}
                >
                  <Cpu className="mb-1.5 h-4 w-4 text-teal-600" strokeWidth={1.75} aria-hidden="true" />
                  <span className="text-xs font-bold">Smart Drop-Box</span>
                  <span className="text-[11px] text-slate-500">Dynamic QR 30 detik</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="space-y-4">
            {channel === "partner_photo" ? (
              <>
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <div className="flex flex-col items-center justify-center px-4 py-6 text-center">
                    <Camera className="mb-2 h-6 w-6 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
                    <p className="text-xs font-semibold text-slate-700">
                      Kamera Live (Galeri Terkunci)
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Foto otomatis diberi watermark titik, koordinat GPS, dan jam WIB.
                    </p>
                  </div>
                  <div className="border-t border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600 tabular-nums">
                    <span className="font-semibold text-emerald-700">Watermark:</span> Bank Sampah
                    Lintas Winongo • -7.7891, 110.3584 • WIB
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">Ukuran &amp; kategori contoh</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "small", label: "Kecil", w: "0,3 kg" },
                        { id: "medium", label: "Sedang", w: "0,7 kg" },
                        { id: "full", label: "Penuh", w: "1,5 kg" },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        aria-pressed={wasteSize === s.id}
                        onClick={() => setWasteSize(s.id)}
                        className={cn(
                          "rounded-xl border py-2 text-center text-xs transition-colors",
                          wasteSize === s.id
                            ? "border-emerald-500 bg-emerald-50/70 font-bold text-emerald-900"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                        )}
                      >
                        <p>{s.label}</p>
                        <p className="text-[11px] font-normal text-slate-500 tabular-nums">{s.w}</p>
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      aria-pressed={wasteCategory === "pet_plastic"}
                      onClick={() => setWasteCategory("pet_plastic")}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-left text-xs transition-colors",
                        wasteCategory === "pet_plastic"
                          ? "border-emerald-500 bg-emerald-50/70 font-bold text-emerald-900"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                      )}
                    >
                      Plastik PET <span className="font-normal text-slate-500">(500/kg)</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={wasteCategory === "mixed_residue"}
                      onClick={() => setWasteCategory("mixed_residue")}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-left text-xs transition-colors",
                        wasteCategory === "mixed_residue"
                          ? "border-emerald-500 bg-emerald-50/70 font-bold text-emerald-900"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                      )}
                    >
                      Campuran <span className="font-normal text-slate-500">(200/kg)</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                    <QrCode className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">Scan Dynamic QR 30 Detik</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                      Load cell menimbang berat botol PET bersih secara presisi tanpa foto manual.
                    </p>
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 tabular-nums">
                  Kuitansi: <code className="font-mono font-semibold">IOT-TUGU-DEMO</code> •{" "}
                  <strong>0,50 kg PET</strong>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={simVest}
                onClick={() => setSimVest((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                  simVest
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-white text-slate-500",
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                Vest 1,1x
              </button>
              <button
                type="button"
                aria-pressed={simHotspot}
                onClick={() => setSimHotspot((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                  simHotspot
                    ? "border-red-200 bg-red-50 text-red-700"
                    : "border-slate-200 bg-white text-slate-500",
                )}
              >
                <Flame className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                Hotspot 1,5x
              </button>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white px-4 text-xs tabular-nums">
              <div className="flex items-center justify-between py-2.5 text-slate-600">
                <span>Batas Pedometer Lock (2,4 km × 0,5)</span>
                <span className="font-semibold text-slate-900">1,20 kg</span>
              </div>
              <div className="flex items-center justify-between py-2.5 text-slate-600">
                <span>Berat disetor / sah diklaim</span>
                <span className="font-semibold text-slate-900">
                  {formatNumberId(weightKg, 2)} / {formatNumberId(impact.eligibleWeightKg, 2)} kg
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5 text-slate-600">
                <span>Reduksi emisi karbon</span>
                <span className="font-semibold text-teal-700">
                  {formatNumberId(impact.co2ReducedKg, 2)} kg CO2e
                </span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="font-bold text-slate-900">Simulasi EcoPoints</span>
                <span className="text-lg font-extrabold text-emerald-600">
                  +{formatNumberId(impact.pointsEarned)} poin
                </span>
              </div>
            </div>

            {impact.pedometerCapped ? (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" strokeWidth={2} aria-hidden="true" />
                <p>
                  <strong>Pedometer Lock aktif:</strong> klaim poin dibatasi 1,20 kg (maks 500 g/km);
                  kelebihan tetap tercatat sebagai donasi &amp; reduksi CO2e.
                </p>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                Pilih ukuran <strong>Penuh (1,5 kg)</strong> di langkah sebelumnya untuk melihat
                pembatasan otomatis <strong>GPS Pedometer Lock (≤ 500 g/km)</strong>.
              </p>
            )}
          </div>
        )}

        <DialogFooter className="flex-row justify-between gap-2 pt-1 sm:justify-between">
          {step > 1 ? (
            <Button variant="ghost" size="sm" onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}>
              <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Kembali</span>
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => handleOpenChange(false)}>
              Tutup
            </Button>
          )}

          {step < 3 ? (
            <Button size="sm" onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}>
              <span>Lanjut</span>
              <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </Button>
          ) : (
            <Button size="sm" onClick={() => handleOpenChange(false)}>
              Selesai
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
