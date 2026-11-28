"use client";

import { useMemo, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Cpu,
  Eye,
  Flame,
  Loader2,
  MapPin,
  Plus,
  Recycle,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminApproveMonthlyTop10,
  adminCreateDropOffPoint,
  adminDeleteDropOffPoint,
  adminDisqualifyAuditEntry,
  adminDisqualifySession,
  adminGetMonthlyAuditTop15,
  adminModerateHotspot,
  adminReviewAccount,
  adminUpdateDropOffPoint,
} from "@/actions/admin";
import type {
  HeatmapCollectionPoint,
  HeatmapWildHotspot,
} from "@/components/dashboard/AdminHeatmapLeaflet";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DIY_DISTRICTS,
  formatNumberId,
  formatOpenDays,
  formatTimeShort,
  formatWibDateTime,
  PIN_CATEGORY_META,
  type PinCategory,
} from "@/lib/formatters";
import type { Database } from "@/types/database.types";

const AdminHeatmapLeaflet = dynamic(
  () => import("@/components/dashboard/AdminHeatmapLeaflet"),
  {
    ssr: false,
    loading: () => <Skeleton className="h-full w-full rounded-none" />,
  },
);

type DropOffRow = Database["public"]["Tables"]["drop_off_points"]["Row"];
type UserRow = Database["public"]["Tables"]["users"]["Row"];
type AuditRow = Database["public"]["Tables"]["monthly_winner_audits"]["Row"];
type SessionRow = Database["public"]["Tables"]["plogging_sessions"]["Row"];

export interface AdminAuditEntry {
  audit: AuditRow;
  user: Pick<UserRow, "id" | "full_name" | "email" | "has_vest" | "monthly_points"> | null;
  sessions: Array<
    SessionRow & {
      grams_per_km: number | null;
      avg_pace_min_per_km: number | null;
    }
  >;
}

interface AdminDashboardClientProps {
  periodMonth: string;
  initialPins: DropOffRow[];
  initialPendingAccounts: UserRow[];
  initialAuditTop15: AdminAuditEntry[];
  heatmapCollectionPoints: HeatmapCollectionPoint[];
  heatmapWildHotspots: HeatmapWildHotspot[];
  totalEventsCount: number;
}

export function AdminDashboardClient({
  periodMonth: initialPeriod,
  initialPins,
  initialPendingAccounts,
  initialAuditTop15,
  heatmapCollectionPoints,
  heatmapWildHotspots,
  totalEventsCount,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [periodMonth, setPeriodMonth] = useState(initialPeriod);
  const [pins, setPins] = useState<DropOffRow[]>(initialPins);
  const [pendingAccounts, setPendingAccounts] = useState<UserRow[]>(initialPendingAccounts);
  const [auditEntries, setAuditEntries] = useState<AdminAuditEntry[]>(initialAuditTop15);
  const [hotspots, setHotspots] = useState<HeatmapWildHotspot[]>(heatmapWildHotspots);

  const [isApprovingTop10, startApproveTop10] = useTransition();
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Proof Inspection Modal
  const [inspectEntry, setInspectEntry] = useState<AdminAuditEntry | null>(null);

  // Create Pin Modal
  const [createPinOpen, setCreatePinOpen] = useState(false);
  const [isCreatingPin, startCreatePin] = useTransition();
  const [newName, setNewName] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newCategory, setNewCategory] = useState<PinCategory>("smart_dropbox");
  const [newDistrict, setNewDistrict] = useState<string>(DIY_DISTRICTS[0]);
  const [newLat, setNewLat] = useState("-7.782889");
  const [newLng, setNewLng] = useState("110.367083");
  const [newOpenTime, setNewOpenTime] = useState("00:00");
  const [newCloseTime, setNewCloseTime] = useState("23:59");
  const [newNotes, setNewNotes] = useState("");

  const smartDropboxes = useMemo(
    () => pins.filter((p) => p.pin_category === "smart_dropbox"),
    [pins],
  );

  const pendingHotspots = useMemo(
    () => hotspots.filter((h) => !h.is_active),
    [hotspots],
  );

  const totalWasteKg = useMemo(
    () =>
      Number(
        heatmapCollectionPoints
          .reduce((acc, p) => acc + p.total_weight_kg, 0)
          .toFixed(2),
      ),
    [heatmapCollectionPoints],
  );

  const totalSessions = useMemo(
    () => heatmapCollectionPoints.reduce((acc, p) => acc + p.session_count, 0),
    [heatmapCollectionPoints],
  );

  const handleReloadAudit = async (nextPeriod: string) => {
    setPeriodMonth(nextPeriod);
    if (!/^\d{4}-\d{2}$/.test(nextPeriod)) return;
    setLoadingAudit(true);
    const res = await adminGetMonthlyAuditTop15(nextPeriod);
    setLoadingAudit(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setAuditEntries(res.data ?? []);
  };

  const handleApproveTop10 = () => {
    startApproveTop10(async () => {
      const res = await adminApproveMonthlyTop10(periodMonth);
      if (res.error || !res.data) {
        toast.error(res.error ?? "Gagal mengesahkan pemenang Top 10.");
        return;
      }
      toast.success(
        `Top 10 periode ${res.data.period_month} disahkan (${res.data.approved_count} pemenang). Hadiah dikirim ke My Rewards.`,
      );
      await handleReloadAudit(periodMonth);
      router.refresh();
    });
  };

  const handleDisqualifyAudit = async (auditId: string) => {
    const res = await adminDisqualifyAuditEntry(auditId);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setAuditEntries((prev) =>
      prev.map((e) =>
        e.audit.id === auditId
          ? { ...e, audit: { ...e.audit, audit_status: "disqualified" } }
          : e,
      ),
    );
    toast.success("Peserta didiskualifikasi dari klasemen bulan ini.");
  };

  const handleDisqualifySession = async (sessionId: string) => {
    const res = await adminDisqualifySession(sessionId);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setInspectEntry((prev) =>
      prev
        ? {
            ...prev,
            sessions: prev.sessions.map((s) =>
              s.id === sessionId ? { ...s, verification_status: "disqualified" } : s,
            ),
          }
        : null,
    );
    toast.success("Sesi didiskualifikasi dan poin otomatis dikurangi.");
  };

  const handleReviewAccount = async (userId: string, status: "active" | "suspended") => {
    const res = await adminReviewAccount({ userId, status });
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setPendingAccounts((prev) => prev.filter((u) => u.id !== userId));
    toast.success(
      status === "active" ? "Akun disetujui dan diaktifkan." : "Akun ditolak/dinonaktifkan.",
    );
    router.refresh();
  };

  const handleModerateHotspot = async (dropOffId: string, approve: boolean) => {
    const res = await adminModerateHotspot({ dropOffId, approve });
    if (res.error) {
      toast.error(res.error);
      return;
    }
    if (approve) {
      setHotspots((prev) =>
        prev.map((h) => (h.id === dropOffId ? { ...h, is_active: true } : h)),
      );
      setPins((prev) =>
        prev.map((p) => (p.id === dropOffId ? { ...p, is_active: true } : p)),
      );
      toast.success("Hotspot disetujui sebagai Pin Merah (Bonus 1,5x).");
    } else {
      setHotspots((prev) => prev.filter((h) => h.id !== dropOffId));
      setPins((prev) => prev.filter((p) => p.id !== dropOffId));
      toast.info("Laporan hotspot ditolak dan dihapus.");
    }
  };

  const handleTogglePinActive = async (pin: DropOffRow) => {
    const res = await adminUpdateDropOffPoint({ id: pin.id, isActive: !pin.is_active });
    if (res.error || !res.data) {
      toast.error(res.error ?? "Gagal mengubah status titik.");
      return;
    }
    setPins((prev) => prev.map((p) => (p.id === pin.id ? res.data! : p)));
    toast.success(`Titik ${pin.name} ${res.data.is_active ? "diaktifkan" : "dinonaktifkan"}.`);
  };

  const handleResetLiner = async (pin: DropOffRow) => {
    const res = await adminUpdateDropOffPoint({ id: pin.id, linerFillPercent: 0 });
    if (res.error || !res.data) {
      toast.error(res.error ?? "Gagal mereset status liner IoT.");
      return;
    }
    setPins((prev) => prev.map((p) => (p.id === pin.id ? res.data! : p)));
    toast.success(`Liner ${pin.name} ditandai sudah dijemput (0%).`);
  };

  const handleDeletePin = async (id: string) => {
    const res = await adminDeleteDropOffPoint(id);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setPins((prev) => prev.filter((p) => p.id !== id));
    toast.info("Titik drop-off dihapus.");
  };

  const handleCreatePin = (e: React.FormEvent) => {
    e.preventDefault();
    startCreatePin(async () => {
      const res = await adminCreateDropOffPoint({
        name: newName,
        address: newAddress.trim() || undefined,
        pinCategory: newCategory,
        latitude: Number(newLat),
        longitude: Number(newLng),
        acceptedWaste:
          newCategory === "smart_dropbox" || newCategory === "mitra_kafe" ? "pet_only" : "all",
        openDays: [1, 2, 3, 4, 5, 6, 7],
        openTime: `${newOpenTime}:00`,
        closeTime: `${newCloseTime}:00`,
        wilayahDiy: newDistrict,
        operationalNotes: newNotes.trim() || undefined,
        isActive: true,
      });

      if (res.error || !res.data) {
        toast.error(res.error ?? "Gagal menambahkan titik DIY.");
        return;
      }

      setPins((prev) => [res.data!, ...prev]);
      toast.success("Titik drop-off DIY baru berhasil ditambahkan.");
      setCreatePinOpen(false);
      setNewName("");
      setNewAddress("");
      setNewNotes("");
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Top Actions */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Super Admin Dashboard DIY
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Kendali ekosistem JogGing: City Waste Heatmap, Liner IoT, Moderasi Pin Merah, Audit Top 15 &amp; Verifikasi Akun.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <a href="#verifikasi-akun">
              <ShieldCheck className="h-4 w-4 text-amber-600" strokeWidth={2} aria-hidden="true" />
              <span>Verifikasi Akun</span>
              {pendingAccounts.length > 0 && (
                <Badge variant="amber" className="ml-1 tabular-nums">
                  {pendingAccounts.length}
                </Badge>
              )}
            </a>
          </Button>
          <Button variant="outline" onClick={() => setCreatePinOpen(true)}>
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Tambah Titik DIY</span>
          </Button>
          <Button onClick={handleApproveTop10} disabled={isApprovingTop10}>
            {isApprovingTop10 ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            )}
            <span>Approve Top 10</span>
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold text-slate-500">Total Event &amp; Titik DIY</p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900 tabular-nums">
                {formatNumberId(totalEventsCount)}{" "}
                <span className="text-sm font-semibold text-slate-500">
                  event • {pins.filter((p) => p.is_active).length} pin
                </span>
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Building2 className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold text-slate-500">Total Sesi Valid Terdata</p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900 tabular-nums">
                {formatNumberId(totalSessions)}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <Users className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold text-slate-500">Total Sampah Ekosistem (kg)</p>
              <p className="mt-1 text-3xl font-extrabold text-emerald-600 tabular-nums">
                {formatNumberId(totalWasteKg, 2)}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Recycle className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Primary Two-Column Command Area: Heatmap + Liner IoT (Left) | Audit Anti-Cheat Top 15 (Right) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT COLUMN (6 cols) */}
        <div className="space-y-6 xl:col-span-6">
          <Card>
            <CardHeader>
              <CardTitle>City Waste Heatmap DIY</CardTitle>
              <p className="text-xs text-slate-500">
                Sebaran volume setoran titik DIY dan titik laporan sampah liar (Pin Merah) untuk DLH.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="h-72 overflow-hidden rounded-xl border border-slate-200">
                <AdminHeatmapLeaflet
                  collectionPoints={heatmapCollectionPoints}
                  wildHotspots={hotspots}
                />
              </div>

              {/* IoT Smart Drop-Box Liner Monitor */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <Cpu className="h-4 w-4 text-teal-600" strokeWidth={2} aria-hidden="true" />
                    Monitoring Liner Smart IoT Drop-Box ({smartDropboxes.length} Unit)
                  </h3>
                  <span className="text-[11px] font-medium text-slate-500">
                    Peringatan jemput ≥ 85%
                  </span>
                </div>

                <div className="space-y-2">
                  {smartDropboxes.map((box) => {
                    const fill = box.liner_fill_percent ?? 0;
                    const critical = fill >= 85;
                    return (
                      <div
                        key={box.id}
                        className={`rounded-xl border p-3 ${
                          critical ? "border-red-200 bg-red-50/50" : "border-slate-200 bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-bold text-slate-900">{box.name}</span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-extrabold tabular-nums ${
                                critical ? "text-red-700" : "text-teal-700"
                              }`}
                            >
                              {fill}%
                            </span>
                            {fill > 0 && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => void handleResetLiner(box)}
                              >
                                Reset 0%
                              </Button>
                            )}
                          </div>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full ${
                              fill >= 90
                                ? "bg-red-500"
                                : fill >= 85
                                  ? "bg-amber-500"
                                  : "bg-teal-600"
                            }`}
                            style={{ width: `${Math.min(100, fill)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Pending Wild Hotspot Moderation */}
              {pendingHotspots.length > 0 && (
                <div className="space-y-2 border-t border-slate-200 pt-4">
                  <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-red-700">
                    <Flame className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    Moderasi Laporan Sampah Liar ({pendingHotspots.length})
                  </h3>
                  {pendingHotspots.map((hs) => (
                    <div
                      key={hs.id}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-red-200 bg-red-50/40 p-3 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-900">{hs.name}</p>
                        <p className="text-[11px] text-slate-600">
                          {hs.wilayah_diy ?? "DIY"} • {hs.operational_notes}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <Button
                          size="sm"
                          onClick={() => void handleModerateHotspot(hs.id, true)}
                        >
                          Aktifkan Pin Merah
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-red-600"
                          onClick={() => void handleModerateHotspot(hs.id, false)}
                        >
                          Tolak
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN (6 cols): Anti-Cheat Audit Top 15 */}
        <div id="audit-top15" className="xl:col-span-6">
          <Card className="h-full">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="inline-flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-amber-500" strokeWidth={2} aria-hidden="true" />
                  Panel Audit Anti-Cheat Top 15
                </CardTitle>
                <p className="mt-0.5 text-xs text-slate-500">
                  Verifikasi jarak, pace, rasio g/km (≤ 500 g/km), dan bukti foto/QR sebelum mengesahkan Top 10.
                </p>
              </div>
              <Input
                type="month"
                value={periodMonth}
                onChange={(e) => void handleReloadAudit(e.target.value)}
                aria-label="Filter periode audit bulanan"
                className="h-9 w-40"
              />
            </CardHeader>
            <CardContent>
              {loadingAudit ? (
                <div className="space-y-2">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : auditEntries.length === 0 ? (
                <EmptyState
                  icon={ShieldAlert}
                  title={`Belum ada snapshot audit periode ${periodMonth}`}
                  description="Snapshot Top 15 dibuat otomatis oleh cron reset bulanan pada tanggal 1 pukul 00.00 WIB."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>Pelari</TableHead>
                      <TableHead>Jarak / Berat / Rasio</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditEntries.map((entry) => {
                      const totalDist = entry.sessions.reduce(
                        (a, s) => a + Number(s.distance_km),
                        0,
                      );
                      const totalWt = entry.sessions.reduce(
                        (a, s) => a + Number(s.estimated_weight_kg),
                        0,
                      );
                      const gPerKm = totalDist > 0 ? Math.round((totalWt * 1000) / totalDist) : 0;
                      const suspicious = gPerKm > 500;
                      return (
                        <TableRow key={entry.audit.id}>
                          <TableCell className="font-extrabold tabular-nums">
                            #{entry.audit.final_rank}
                          </TableCell>
                          <TableCell>
                            <p className="font-bold text-slate-900">
                              {entry.user?.full_name ?? "Plogger"}
                            </p>
                            <p className="text-xs font-semibold text-emerald-700 tabular-nums">
                              {formatNumberId(entry.audit.snapshot_points)} poin
                            </p>
                          </TableCell>
                          <TableCell className="text-xs tabular-nums">
                            <p>
                              {formatNumberId(totalDist, 1)} km • {formatNumberId(totalWt, 2)} kg
                            </p>
                            <p
                              className={
                                suspicious ? "font-bold text-red-600" : "text-slate-500"
                              }
                            >
                              {gPerKm} g/km {suspicious ? "(Melebihi batas)" : ""}
                            </p>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                entry.audit.audit_status === "approved"
                                  ? "default"
                                  : entry.audit.audit_status === "disqualified"
                                    ? "red"
                                    : "amber"
                              }
                            >
                              {entry.audit.audit_status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="icon-sm"
                                variant="outline"
                                aria-label="Inspeksi bukti sesi"
                                onClick={() => setInspectEntry(entry)}
                              >
                                <Eye className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                              </Button>
                              {entry.audit.audit_status !== "disqualified" && (
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => void handleDisqualifyAudit(entry.audit.id)}
                                >
                                  Diskualifikasi
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Pending Account Approvals */}
      <Card id="verifikasi-akun">
        <CardHeader>
          <CardTitle>Persetujuan Akun Pending (Komunitas / EO &amp; Mitra Bisnis)</CardTitle>
        </CardHeader>
        <CardContent>
          {pendingAccounts.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="Tidak ada akun menunggu persetujuan"
              description="Semua pendaftaran Komunitas/EO dan Mitra Bisnis sudah diproses."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama Instansi / Komunitas</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Peran</TableHead>
                  <TableHead>Tanggal Daftar</TableHead>
                  <TableHead className="text-right">Keputusan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pendingAccounts.map((acc) => (
                  <TableRow key={acc.id}>
                    <TableCell className="font-bold">{acc.full_name}</TableCell>
                    <TableCell className="text-xs text-slate-600">{acc.email}</TableCell>
                    <TableCell>
                      <Badge variant={acc.role === "operator" ? "violet" : "sky"}>
                        {acc.role === "operator" ? "Komunitas / EO" : "Mitra Bisnis"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {formatWibDateTime(acc.created_at)}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          onClick={() => void handleReviewAccount(acc.id, "active")}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                          <span>Setujui</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-red-600 hover:bg-red-50"
                          onClick={() => void handleReviewAccount(acc.id, "suspended")}
                        >
                          <X className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                          <span>Tolak</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* DIY Drop-Off Points CRUD Table */}
      <Card id="kelola-pin">
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle>Database Titik Drop-Off DIY ({pins.length} Titik)</CardTitle>
            <p className="mt-0.5 text-xs text-slate-500">
              Kelola status aktif/nonaktif seluruh pin peta Yogyakarta.
            </p>
          </div>
          <Button size="sm" onClick={() => setCreatePinOpen(true)}>
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Tambah Titik</span>
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama Titik &amp; Wilayah</TableHead>
                <TableHead>Kategori</TableHead>
                <TableHead>Jadwal WIB</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pins.map((pin) => {
                const meta =
                  PIN_CATEGORY_META[pin.pin_category as PinCategory] ??
                  PIN_CATEGORY_META.bank_sampah;
                return (
                  <TableRow key={pin.id}>
                    <TableCell>
                      <p className="font-bold text-slate-900">{pin.name}</p>
                      <p className="text-xs text-slate-500">
                        {pin.wilayah_diy ?? "DIY"} • {pin.accepted_waste === "pet_only" ? "PET Only" : "Semua"}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{meta.shortLabel}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600 tabular-nums">
                      {formatOpenDays(pin.open_days)} ({formatTimeShort(pin.open_time)}-
                      {formatTimeShort(pin.close_time)})
                    </TableCell>
                    <TableCell>
                      <Badge variant={pin.is_active ? "default" : "slate"}>
                        {pin.is_active ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleTogglePinActive(pin)}
                        >
                          {pin.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Hapus titik ${pin.name}`}
                          className="text-red-600 hover:bg-red-50"
                          onClick={() => void handleDeletePin(pin.id)}
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Modal: Inspect Audit Evidence */}
      <Dialog open={inspectEntry !== null} onOpenChange={(o) => !o && setInspectEntry(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              Bukti Setoran Audit • {inspectEntry?.user?.full_name ?? "Pelari"}
            </DialogTitle>
            <DialogDescription>
              Periksa pace lari, rasio gram/km, dan bukti foto watermark / kode QR IoT.
            </DialogDescription>
          </DialogHeader>
          {inspectEntry && (
            <div className="max-h-96 space-y-3 overflow-y-auto">
              {inspectEntry.sessions.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  Tidak ada sesi terekam pada periode ini.
                </p>
              ) : (
                inspectEntry.sessions.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{s.submission_channel}</Badge>
                        <Badge variant={s.verification_status === "valid" ? "default" : "red"}>
                          {s.verification_status}
                        </Badge>
                      </div>
                      <span className="text-slate-500">{formatWibDateTime(s.created_at)}</span>
                    </div>

                    <div className="mt-2 grid grid-cols-4 gap-2 tabular-nums">
                      <div>
                        <span className="text-slate-500">Jarak:</span>{" "}
                        <strong>{s.distance_km} km</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Berat:</span>{" "}
                        <strong>{s.estimated_weight_kg} kg</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Pace:</span>{" "}
                        <strong>{s.avg_pace_min_per_km ?? "-"} m/km</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Rasio:</span>{" "}
                        <strong
                          className={
                            (s.grams_per_km ?? 0) > 500 ? "text-red-600" : "text-slate-900"
                          }
                        >
                          {s.grams_per_km ?? 0} g/km
                        </strong>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
                      <div className="text-slate-600">
                        {s.qr_receipt_code ? (
                          <span>
                            Kuitansi QR: <code className="font-mono font-bold">{s.qr_receipt_code}</code>
                          </span>
                        ) : s.proof_photo_url ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                            Foto Watermark: <code className="font-mono">{s.proof_photo_url}</code>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Bukti tidak tersedia
                          </span>
                        )}
                      </div>

                      {s.verification_status === "valid" && (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => void handleDisqualifySession(s.id)}
                        >
                          Diskualifikasi Sesi
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal: Create DIY Drop-Off Point */}
      <Dialog open={createPinOpen} onOpenChange={setCreatePinOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Tambah Titik Drop-Off DIY</DialogTitle>
            <DialogDescription>
              Tambahkan titik resmi ke database peta Yogyakarta.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePin} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-800">Kategori Pin</label>
              <Select
                value={newCategory}
                onValueChange={(v) => setNewCategory(v as PinCategory)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="smart_dropbox">Smart IoT Drop-Box (24 Jam • PET Only)</SelectItem>
                  <SelectItem value="bank_sampah">Bank Sampah / TPS3R</SelectItem>
                  <SelectItem value="mitra_kafe">Mitra Kafe (PET Only)</SelectItem>
                  <SelectItem value="depo_pemkot">Depo / TPS Pemkot</SelectItem>
                  <SelectItem value="wild_hotspot">Hotspot Sampah Liar (1,5x)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label htmlFor="a-name" className="text-xs font-bold text-slate-800">
                Nama Titik
              </label>
              <Input
                id="a-name"
                required
                placeholder="Contoh: Smart Drop-Box #6 Taman Pintar"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="a-addr" className="text-xs font-bold text-slate-800">
                Alamat
              </label>
              <Input
                id="a-addr"
                placeholder="Jl. Panembahan Senopati, Kota Yogyakarta"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Wilayah DIY</label>
                <Select value={newDistrict} onValueChange={setNewDistrict}>
                  <SelectTrigger>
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
                <label htmlFor="a-lat" className="text-xs font-bold text-slate-800">
                  Latitude
                </label>
                <Input
                  id="a-lat"
                  type="number"
                  step="0.000001"
                  required
                  value={newLat}
                  onChange={(e) => setNewLat(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="a-lng" className="text-xs font-bold text-slate-800">
                  Longitude
                </label>
                <Input
                  id="a-lng"
                  type="number"
                  step="0.000001"
                  required
                  value={newLng}
                  onChange={(e) => setNewLng(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor="a-open" className="text-xs font-bold text-slate-800">
                  Jam Buka WIB
                </label>
                <Input
                  id="a-open"
                  type="time"
                  required
                  value={newOpenTime}
                  onChange={(e) => setNewOpenTime(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="a-close" className="text-xs font-bold text-slate-800">
                  Jam Tutup WIB
                </label>
                <Input
                  id="a-close"
                  type="time"
                  required
                  value={newCloseTime}
                  onChange={(e) => setNewCloseTime(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="a-notes" className="text-xs font-bold text-slate-800">
                Catatan Operasional (Opsional)
              </label>
              <Input
                id="a-notes"
                placeholder="Informasi akses titik atau penanggung jawab"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setCreatePinOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isCreatingPin}>
                {isCreatingPin ? "Menyimpan..." : "Simpan Titik"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
