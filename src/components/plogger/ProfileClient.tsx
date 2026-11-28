"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  Camera,
  CheckCircle2,
  Cpu,
  Flame,
  Footprints,
  Loader2,
  LogOut,
  MapPin,
  QrCode,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { logout } from "@/actions/auth";
import { reportWildHotspot } from "@/actions/community";
import { claimVestSerial } from "@/actions/vest";
import { EmptyState } from "@/components/shared/EmptyState";
import { LiveCameraWatermark } from "@/components/tracker/LiveCameraWatermark";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BADGE_CATALOG,
  DIY_DISTRICTS,
  formatNumberId,
  formatWibDateTime,
  getInitials,
} from "@/lib/formatters";
import type { Database } from "@/types/database.types";

type UserRow = Database["public"]["Tables"]["users"]["Row"];
type BadgeRow = Database["public"]["Tables"]["user_badges"]["Row"];
type SessionRow = Database["public"]["Tables"]["plogging_sessions"]["Row"];

interface ProfileClientProps {
  profile: UserRow;
  vestStatus: { hasVest: boolean; serialCode: string | null; claimedAt: string | null };
  badges: BadgeRow[];
  sessions: SessionRow[];
}

export function ProfileClient({
  profile,
  vestStatus,
  badges,
  sessions,
}: ProfileClientProps) {
  const router = useRouter();
  const [hasVest, setHasVest] = useState(vestStatus.hasVest || profile.has_vest);
  const [serialCode, setSerialCode] = useState(vestStatus.serialCode ?? "");
  const [claimedSerial, setClaimedSerial] = useState(vestStatus.serialCode);
  const [isClaiming, startClaimTransition] = useTransition();
  const [isLoggingOut, startLogoutTransition] = useTransition();

  // Wild Hotspot Report Modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [hsName, setHsName] = useState("");
  const [hsAddress, setHsAddress] = useState("");
  const [hsDistrict, setHsDistrict] = useState<string>(DIY_DISTRICTS[0]);
  const [hsNotes, setHsNotes] = useState("");
  const [hsHazard, setHsHazard] = useState(false);
  const [hsCoords, setHsCoords] = useState<[number, number]>([-7.7956, 110.3695]);
  const [hsPhotoPreview, setHsPhotoPreview] = useState<string | null>(null);
  const [isReporting, startReportTransition] = useTransition();

  const unlockedSet = new Set(badges.map((b) => b.badge_code));

  const openReportModal = () => {
    setReportOpen(true);
    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setHsCoords([pos.coords.latitude, pos.coords.longitude]),
        () => {
          // keep Jogja default fallback
        },
        { enableHighAccuracy: true, timeout: 6000 },
      );
    }
  };

  const handleActivateVest = (e: React.FormEvent) => {
    e.preventDefault();
    startClaimTransition(async () => {
      const res = await claimVestSerial({ serialCode });
      if (res.error || !res.data) {
        toast.error(res.error ?? "Kode seri rompi tidak valid atau sudah diklaim.");
        return;
      }
      setHasVest(true);
      setClaimedSerial(res.data.serial_code);
      toast.success("Sustainable Plogging Vest aktif! Bonus +10% berlaku permanen.");
      router.refresh();
    });
  };

  const handleSubmitHotspot = (e: React.FormEvent) => {
    e.preventDefault();
    startReportTransition(async () => {
      const res = await reportWildHotspot({
        name: hsName,
        address: hsAddress,
        latitude: hsCoords[0],
        longitude: hsCoords[1],
        wilayahDiy: hsDistrict,
        operationalNotes: hsNotes.trim() || undefined,
        containsHazardB3OrGlass: hsHazard,
      });

      if (res.error || !res.data) {
        toast.error(res.error ?? "Gagal mengirim laporan sampah liar.");
        return;
      }

      toast.success("Laporan titik sampah liar terkirim untuk moderasi Super Admin.");
      setReportOpen(false);
      setHsName("");
      setHsAddress("");
      setHsNotes("");
      setHsHazard(false);
      setHsPhotoPreview(null);
    });
  };

  const handleLogout = () => {
    startLogoutTransition(async () => {
      await logout();
      toast.success("Berhasil keluar dari akun.");
      router.push("/login");
      router.refresh();
    });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5">
        <h1 className="text-lg font-extrabold text-slate-900">Profil Pelari</h1>
        <Button
          variant="ghost"
          size="sm"
          className="text-red-600 hover:bg-red-50 hover:text-red-700"
          onClick={handleLogout}
          disabled={isLoggingOut}
        >
          <LogOut className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          <span>Keluar</span>
        </Button>
      </header>

      <main className="space-y-4 p-4">
        {/* Identity Card */}
        <Card>
          <CardContent className="flex items-center gap-3.5 p-4">
            <Avatar className="h-14 w-14">
              {profile.avatar_url && <AvatarImage src={profile.avatar_url} alt={profile.full_name} />}
              <AvatarFallback className="text-base">{getInitials(profile.full_name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-extrabold text-slate-900">{profile.full_name}</p>
              <p className="truncate text-xs text-slate-500">{profile.email}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge variant={hasVest ? "default" : "slate"}>
                  <ShieldCheck className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  {hasVest ? "Vest Aktif +10%" : "Vest Belum Aktif"}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Action CTA: Report Wild Hotspot */}
        <Button
          variant="outline"
          size="lg"
          className="w-full justify-between border-red-200 bg-red-50/50 text-red-700 hover:bg-red-50 hover:text-red-800"
          onClick={openReportModal}
        >
          <span className="inline-flex items-center gap-2 font-bold">
            <Flame className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            + Lapor Sampah Liar (Kandidat Pin Merah)
          </span>
          <Camera className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </Button>

        {/* Vest Serial Activation Card */}
        <section id="vest" aria-label="Aktivasi Plogging Vest">
          <Card>
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Aktivasi Plogging Vest</h2>
                  <p className="text-xs text-slate-500">
                    Masukkan kode seri 6 karakter dari hangtag rompi untuk bonus permanen +10%.
                  </p>
                </div>
                <ShieldCheck
                  className={`h-6 w-6 shrink-0 ${hasVest ? "text-emerald-600" : "text-slate-300"}`}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </div>

              {hasVest ? (
                <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                    Pengali Poin 1,1x Aktif Permanen
                  </span>
                  {claimedSerial && (
                    <code className="font-mono font-bold text-emerald-800">{claimedSerial}</code>
                  )}
                </div>
              ) : (
                <form onSubmit={handleActivateVest} className="space-y-2.5">
                  <Input
                    value={serialCode}
                    onChange={(e) => setSerialCode(e.target.value.toUpperCase())}
                    placeholder="Masukkan kode seri (contoh: JG-8842)"
                    aria-label="Kode seri rompi JogGing"
                    required
                    maxLength={10}
                    className="font-mono uppercase"
                  />
                  <Button type="submit" size="lg" className="w-full" disabled={isClaiming}>
                    {isClaiming && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    <span>{isClaiming ? "Memverifikasi Kode..." : "Aktifkan Kode Vest"}</span>
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Lifetime Badges Gallery */}
        <section aria-label="Galeri lencana permanen" className="space-y-2.5">
          <h2 className="text-sm font-bold text-slate-900">Lencana Permanen</h2>
          <div className="grid grid-cols-2 gap-2.5">
            {Object.entries(BADGE_CATALOG).map(([code, meta]) => {
              const unlocked = unlockedSet.has(code);
              return (
                <div
                  key={code}
                  className={`rounded-2xl border p-3.5 ${
                    unlocked
                      ? "border-emerald-200 bg-white"
                      : "border-slate-200 bg-slate-100/70 opacity-65"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Award
                      className={`h-5 w-5 ${unlocked ? "text-amber-500" : "text-slate-400"}`}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <Badge variant={unlocked ? "default" : "slate"}>
                      {unlocked ? "Diraih" : "Terkunci"}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs font-bold text-slate-900">{meta.title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                    {meta.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Activity History */}
        <section aria-label="Riwayat aktivitas plogging" className="space-y-2.5">
          <h2 className="text-sm font-bold text-slate-900">Riwayat Aktivitas</h2>
          {sessions.length === 0 ? (
            <EmptyState
              icon={Footprints}
              title="Belum ada riwayat sesi plogging"
              description="Selesaikan sesi plogging pertamamu dan setor sampah di titik drop-off DIY."
              actionLabel="Mulai Plogging"
              actionHref="/tracker"
            />
          ) : (
            <div className="space-y-2.5">
              {sessions.map((s) => {
                const isQr =
                  s.submission_channel === "iot_qr" || s.submission_channel === "event_master_qr";
                return (
                  <Card key={s.id}>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant={isQr ? "teal" : "sky"}>
                          {s.submission_channel === "iot_qr" ? (
                            <>
                              <Cpu className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                              Smart IoT QR
                            </>
                          ) : s.submission_channel === "event_master_qr" ? (
                            <>
                              <QrCode className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                              QR Event Master
                            </>
                          ) : (
                            <>
                              <Camera className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                              Foto Watermark
                            </>
                          )}
                        </Badge>
                        <Badge
                          variant={s.verification_status === "valid" ? "default" : "red"}
                        >
                          {s.verification_status === "valid" ? "Terverifikasi" : "Didiskualifikasi"}
                        </Badge>
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg bg-slate-50 py-1.5">
                          <p className="text-xs font-extrabold text-slate-900 tabular-nums">
                            {formatNumberId(Number(s.distance_km), 2)} km
                          </p>
                          <p className="text-[10px] text-slate-500">Jarak</p>
                        </div>
                        <div className="rounded-lg bg-slate-50 py-1.5">
                          <p className="text-xs font-extrabold text-slate-900 tabular-nums">
                            {formatNumberId(Number(s.estimated_weight_kg), 2)} kg
                          </p>
                          <p className="text-[10px] text-slate-500">Sampah</p>
                        </div>
                        <div className="rounded-lg bg-emerald-50 py-1.5">
                          <p className="text-xs font-extrabold text-emerald-700 tabular-nums">
                            +{formatNumberId(s.points_earned)}
                          </p>
                          <p className="text-[10px] text-emerald-700">EcoPoints</p>
                        </div>
                      </div>

                      <p className="mt-2.5 text-[11px] text-slate-500">
                        {formatWibDateTime(s.created_at)} •{" "}
                        {s.waste_category === "pet_plastic" ? "Plastik PET" : "Campuran"} •{" "}
                        {formatNumberId(Number(s.co2_reduced_kg), 2)} kg CO2e
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Report Wild Hotspot Modal with Mandatory Safety SOP Warning */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Lapor Titik Sampah Liar</DialogTitle>
            <DialogDescription>
              Laporan Anda akan dimoderasi Super Admin untuk menjadi misi Pin Merah (Bonus 1,5x)
              atau diteruskan ke DLH DIY.
            </DialogDescription>
          </DialogHeader>

          {/* Mandatory Safety SOP Box */}
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs leading-relaxed text-red-800"
          >
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" strokeWidth={2} aria-hidden="true" />
            <p>
              <strong>SOP Keselamatan Wajib:</strong> Demi keselamatan, dilarang memungut limbah B3,
              jarum medis, atau pecahan kaca. Cukup foto dan laporkan lokasi melalui formulir ini.
            </p>
          </div>

          <form onSubmit={handleSubmitHotspot} className="space-y-3.5">
            <LiveCameraWatermark
              locationName={hsName.trim() || "Laporan Sampah Liar DIY"}
              latitude={hsCoords[0]}
              longitude={hsCoords[1]}
              capturedPreviewUrl={hsPhotoPreview}
              onCapture={(_file, preview) => setHsPhotoPreview(preview)}
              onRetake={() => setHsPhotoPreview(null)}
            />

            <div className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 tabular-nums border border-slate-200">
              <MapPin className="h-3.5 w-3.5 text-red-500 shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>
                Koordinat GPS otomatis: {hsCoords[0].toFixed(5)}, {hsCoords[1].toFixed(5)}
              </span>
            </div>

            <div className="space-y-1">
              <label htmlFor="hs-name" className="text-xs font-bold text-slate-800">
                Nama Lokasi / Patokan
              </label>
              <Input
                id="hs-name"
                required
                minLength={3}
                placeholder="Contoh: Bahu Jalan Timur Selokan Mataram"
                value={hsName}
                onChange={(e) => setHsName(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-800">Wilayah DIY</label>
              <Select value={hsDistrict} onValueChange={setHsDistrict}>
                <SelectTrigger aria-label="Pilih wilayah DIY">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DIY_DISTRICTS.map((area) => (
                    <SelectItem key={area} value={area}>
                      {area}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label htmlFor="hs-address" className="text-xs font-bold text-slate-800">
                Deskripsi Alamat &amp; Kondisi Tumpukan
              </label>
              <Textarea
                id="hs-address"
                required
                minLength={5}
                placeholder="Jelaskan patokan jalan dan jenis tumpukan sampah yang terlihat..."
                value={hsAddress}
                onChange={(e) => setHsAddress(e.target.value)}
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <input
                type="checkbox"
                checked={hsHazard}
                onChange={(e) => setHsHazard(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-amber-400 accent-red-600"
              />
              <span>
                <strong className="inline-flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5 text-red-600" strokeWidth={2} />
                  Terlihat limbah B3 / pecahan kaca / jarum medis
                </strong>{" "}
                (tandai agar ditangani petugas khusus, bukan pelari umum).
              </span>
            </label>

            <div className="space-y-1">
              <label htmlFor="hs-notes" className="text-xs font-bold text-slate-800">
                Catatan Tambahan (Opsional)
              </label>
              <Input
                id="hs-notes"
                placeholder="Contoh: Akses aman dari sisi trotoar utara"
                value={hsNotes}
                onChange={(e) => setHsNotes(e.target.value)}
              />
            </div>

            <Button type="submit" size="lg" variant="destructive" className="w-full" disabled={isReporting}>
              {isReporting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{isReporting ? "Mengirim Laporan..." : "Kirim Laporan Sampah Liar"}</span>
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
