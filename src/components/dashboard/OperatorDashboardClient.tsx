"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarCheck,
  CheckCircle2,
  Download,
  Flag,
  Loader2,
  Plus,
  Printer,
  QrCode,
  Recycle,
  Users,
} from "lucide-react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { getEventDetail } from "@/actions/community";
import {
  checkInEventParticipant,
  createOfficialEvent,
  getEventLpjSummary,
} from "@/actions/operator";
import { exportEventLpjPdf } from "@/components/pdf/pdf-exporters";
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
import { Input, Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DIY_DISTRICTS, formatNumberId, formatWibDateTime } from "@/lib/formatters";
import type { Database } from "@/types/database.types";

type EventRow = Database["public"]["Tables"]["events"]["Row"];

interface OperatorStats {
  totalEvents: number;
  totalParticipants: number;
  totalWeightKg: number;
}

interface ParticipantRow {
  id: string;
  user_id: string;
  status: string;
  joined_at: string;
  full_name: string;
}

export function OperatorDashboardClient({
  initialEvents,
  stats,
}: {
  initialEvents: EventRow[];
  stats: OperatorStats;
}) {
  const router = useRouter();
  const [events, setEvents] = useState<EventRow[]>(initialEvents);
  const [createOpen, setCreateOpen] = useState(false);
  const [isCreating, startCreateTransition] = useTransition();

  // Create Official Event Form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [districtArea, setDistrictArea] = useState<string>(DIY_DISTRICTS[0]);
  const [meetingPoint, setMeetingPoint] = useState("");
  const [finishPinName, setFinishPinName] = useState("");
  const [finishAddress, setFinishAddress] = useState("");
  const [finishLat, setFinishLat] = useState("-7.782889");
  const [finishLng, setFinishLng] = useState("110.367083");
  const [date, setDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [startTimeStr, setStartTimeStr] = useState("06:00");
  const [endTimeStr, setEndTimeStr] = useState("09:00");
  const [maxQuota, setMaxQuota] = useState("100");

  // QR Event Master Modal
  const [qrModalEvent, setQrModalEvent] = useState<EventRow | null>(null);
  const [qrImageUrl, setQrImageUrl] = useState<string | null>(null);

  // Attendance Modal
  const [attendanceEvent, setAttendanceEvent] = useState<EventRow | null>(null);
  const [participants, setParticipants] = useState<ParticipantRow[]>([]);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [checkingInUserId, setCheckingInUserId] = useState<string | null>(null);

  // PDF Export loading state
  const [exportingEventId, setExportingEventId] = useState<string | null>(null);

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const startIso = new Date(`${date}T${startTimeStr}:00+07:00`).toISOString();
    const endIso = new Date(`${date}T${endTimeStr}:00+07:00`).toISOString();

    startCreateTransition(async () => {
      const res = await createOfficialEvent({
        title,
        description: description.trim() || undefined,
        districtArea,
        meetingPoint,
        finishPinName,
        finishAddress,
        finishLatitude: Number(finishLat),
        finishLongitude: Number(finishLng),
        startTime: startIso,
        endTime: endIso,
        maxQuota: Number(maxQuota) || 100,
      });

      if (res.error || !res.data) {
        toast.error(res.error ?? "Gagal membuat Official Event.");
        return;
      }

      setEvents((prev) => [res.data!.event, ...prev]);
      toast.success("Official Event, Pin Ungu Finis, dan QR Event Master berhasil dibuat.");
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      setMeetingPoint("");
      setFinishPinName("");
      setFinishAddress("");
      router.refresh();
    });
  };

  const handleShowQr = async (ev: EventRow) => {
    if (!ev.event_master_qr) {
      toast.error("Event ini belum memiliki QR Event Master.");
      return;
    }
    setQrModalEvent(ev);
    try {
      const dataUrl = await QRCode.toDataURL(ev.event_master_qr, {
        width: 320,
        margin: 2,
        color: { dark: "#0F172A", light: "#FFFFFF" },
      });
      setQrImageUrl(dataUrl);
    } catch {
      toast.error("Gagal merender gambar QR.");
    }
  };

  const handleOpenAttendance = async (ev: EventRow) => {
    setAttendanceEvent(ev);
    setLoadingAttendance(true);
    const res = await getEventDetail(ev.id);
    setLoadingAttendance(false);
    if (res.error || !res.data) {
      toast.error(res.error ?? "Gagal memuat daftar peserta.");
      setParticipants([]);
      return;
    }
    setParticipants(res.data.participants);
  };

  const handleCheckIn = async (eventId: string, userId: string) => {
    setCheckingInUserId(userId);
    const res = await checkInEventParticipant({ eventId, participantUserId: userId });
    setCheckingInUserId(null);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setParticipants((prev) =>
      prev.map((p) => (p.user_id === userId ? { ...p, status: "checked_in" } : p)),
    );
    toast.success("Kehadiran peserta berhasil dikonfirmasi.");
  };

  const handleExportLpj = async (ev: EventRow) => {
    setExportingEventId(ev.id);
    const res = await getEventLpjSummary(ev.id);
    setExportingEventId(null);
    if (res.error || !res.data) {
      toast.error(res.error ?? "Gagal mengambil ringkasan LPJ acara.");
      return;
    }

    await exportEventLpjPdf({
      eventTitle: res.data.event.title,
      districtArea: res.data.event.district_area,
      meetingPoint: res.data.event.meeting_point,
      startTime: res.data.event.start_time,
      endTime: res.data.event.end_time,
      totalRegistered: res.data.totalRegistered,
      totalCheckedIn: res.data.totalCheckedIn,
      totalValidSessions: res.data.totalValidSessions,
      totalDistanceKm: res.data.totalDistanceKm,
      totalWeightKg: res.data.totalWeightKg,
      petWeightKg: res.data.petWeightKg,
      mixedWeightKg: res.data.mixedWeightKg,
      totalCo2ReducedKg: res.data.totalCo2ReducedKg,
      totalPointsAwarded: res.data.totalPointsAwarded,
    });
    toast.success("Rekap LPJ PDF berhasil diunduh.");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Portal Komunitas &amp; EO
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Kelola Official Event, Pin Ungu pos finis, QR Event Master, absensi peserta, dan rekap LPJ.
          </p>
        </div>
        <Button size="lg" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          <span>Buat Official Event</span>
        </Button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold text-slate-500">Total Official Event</p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900 tabular-nums">
                {formatNumberId(events.length)}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <CalendarCheck className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold text-slate-500">Total Peserta Terdaftar</p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900 tabular-nums">
                {formatNumberId(stats.totalParticipants)}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Users className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold text-slate-500">Total Sampah Acara (kg)</p>
              <p className="mt-1 text-3xl font-extrabold text-emerald-600 tabular-nums">
                {formatNumberId(stats.totalWeightKg, 2)}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Recycle className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Events & Attendance Table */}
      <Card id="absensi">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Manajemen Event Resmi, QR Pos Finis &amp; LPJ</CardTitle>
            <p className="mt-0.5 text-xs text-slate-500">
              Pin Ungu otomatis aktif di peta DIY selama jadwal acara hingga 2 jam setelah selesai.
            </p>
          </div>
        </CardHeader>
        <CardContent id="lpj">
          {events.length === 0 ? (
            <EmptyState
              icon={Flag}
              title="Belum ada Official Event"
              description="Buat Official Event pertama untuk menghasilkan Pin Ungu pos finis dan QR Event Master kolektif."
              actionLabel="+ Buat Official Event"
              onAction={() => setCreateOpen(true)}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama Event &amp; Wilayah</TableHead>
                  <TableHead>Jadwal WIB</TableHead>
                  <TableHead>Pin Ungu &amp; QR</TableHead>
                  <TableHead className="text-right">Aksi Operasional</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((ev) => (
                  <TableRow key={ev.id}>
                    <TableCell>
                      <p className="font-bold text-slate-900">{ev.title}</p>
                      <p className="text-xs text-slate-500">
                        {ev.district_area} • {ev.meeting_point}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600 tabular-nums">
                      <p>{formatWibDateTime(ev.start_time)}</p>
                      <p className="text-slate-400">Kuota {ev.max_quota}</p>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <Badge variant="violet">
                          <Flag className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                          Pin Ungu Aktif
                        </Badge>
                        {ev.event_master_qr && (
                          <code className="text-[11px] font-mono text-slate-500">
                            {ev.event_master_qr}
                          </code>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => void handleShowQr(ev)}>
                          <QrCode className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                          <span>QR Event Master</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleOpenAttendance(ev)}
                        >
                          <Users className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                          <span>Check-In</span>
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => void handleExportLpj(ev)}
                          disabled={exportingEventId === ev.id}
                        >
                          {exportingEventId === ev.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Download className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                          )}
                          <span>Unduh LPJ (PDF)</span>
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

      {/* Modal: Create Official Event */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Buat Official Event &amp; Pin Ungu Finis</DialogTitle>
            <DialogDescription>
              Sistem akan otomatis membuat titik drop-off sementara (Pin Ungu) dan QR Event Master.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateEvent} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="ev-title" className="text-xs font-bold text-slate-800">
                  Nama Event Resmi
                </label>
                <Input
                  id="ev-title"
                  required
                  placeholder="Contoh: Jogja Clean Fun Run 2026"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Kabupaten / Kota DIY</label>
                <Select value={districtArea} onValueChange={setDistrictArea}>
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
                <label htmlFor="ev-quota" className="text-xs font-bold text-slate-800">
                  Kuota Maksimal
                </label>
                <Input
                  id="ev-quota"
                  type="number"
                  min={5}
                  max={5000}
                  required
                  value={maxQuota}
                  onChange={(e) => setMaxQuota(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ev-date" className="text-xs font-bold text-slate-800">
                  Tanggal
                </label>
                <Input
                  id="ev-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="ev-start" className="text-xs font-bold text-slate-800">
                    Mulai WIB
                  </label>
                  <Input
                    id="ev-start"
                    type="time"
                    required
                    value={startTimeStr}
                    onChange={(e) => setStartTimeStr(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ev-end" className="text-xs font-bold text-slate-800">
                    Selesai WIB
                  </label>
                  <Input
                    id="ev-end"
                    type="time"
                    required
                    value={endTimeStr}
                    onChange={(e) => setEndTimeStr(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="ev-meet" className="text-xs font-bold text-slate-800">
                  Titik Kumpul Start
                </label>
                <Input
                  id="ev-meet"
                  required
                  placeholder="Contoh: Halaman Stadion Mandala Krida"
                  value={meetingPoint}
                  onChange={(e) => setMeetingPoint(e.target.value)}
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="ev-pin-name" className="text-xs font-bold text-slate-800">
                  Nama Pos Finis (Pin Ungu)
                </label>
                <Input
                  id="ev-pin-name"
                  required
                  placeholder="Contoh: Pos Timbang Finis Mandala Krida"
                  value={finishPinName}
                  onChange={(e) => setFinishPinName(e.target.value)}
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="ev-pin-addr" className="text-xs font-bold text-slate-800">
                  Alamat Pos Finis
                </label>
                <Input
                  id="ev-pin-addr"
                  required
                  placeholder="Jl. Kemuning, Semaki, Umbulharjo, Yogyakarta"
                  value={finishAddress}
                  onChange={(e) => setFinishAddress(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ev-lat" className="text-xs font-bold text-slate-800">
                  Latitude Pos Finis (DIY)
                </label>
                <Input
                  id="ev-lat"
                  type="number"
                  step="0.000001"
                  required
                  value={finishLat}
                  onChange={(e) => setFinishLat(e.target.value)}
                  className="tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ev-lng" className="text-xs font-bold text-slate-800">
                  Longitude Pos Finis (DIY)
                </label>
                <Input
                  id="ev-lng"
                  type="number"
                  step="0.000001"
                  required
                  value={finishLng}
                  onChange={(e) => setFinishLng(e.target.value)}
                  className="tabular-nums"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="ev-desc" className="text-xs font-bold text-slate-800">
                  Deskripsi Acara (Opsional)
                </label>
                <Textarea
                  id="ev-desc"
                  placeholder="Detail rute, sponsor, dan prosedur setor kolektif di pos finis."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isCreating}>
                {isCreating && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{isCreating ? "Menyimpan..." : "Terbitkan Official Event"}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: QR Event Master */}
      <Dialog open={qrModalEvent !== null} onOpenChange={(o) => !o && setQrModalEvent(null)}>
        <DialogContent className="max-w-sm text-center">
          <DialogHeader>
            <DialogTitle>QR Event Master</DialogTitle>
            <DialogDescription>
              Tampilkan atau cetak kode ini di pos finis untuk Dual-Mode Event Check-Out pelari.
            </DialogDescription>
          </DialogHeader>
          {qrModalEvent && (
            <div className="space-y-3 py-2">
              <p className="text-sm font-bold text-slate-900">{qrModalEvent.title}</p>
              {qrImageUrl && (
                <div className="mx-auto inline-block rounded-2xl border border-slate-200 bg-white p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrImageUrl}
                    alt={`QR Event Master ${qrModalEvent.title}`}
                    width={260}
                    height={260}
                    className="h-64 w-64"
                  />
                </div>
              )}
              <code className="block rounded-xl bg-slate-100 px-3 py-2 font-mono text-sm font-bold text-slate-900">
                {qrModalEvent.event_master_qr}
              </code>
              <Button variant="outline" className="w-full" onClick={() => window.print()}>
                <Printer className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>Cetak Poster QR Pos Finis</span>
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal: Participant Check-In */}
      <Dialog
        open={attendanceEvent !== null}
        onOpenChange={(o) => !o && setAttendanceEvent(null)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Absensi &amp; Check-In Peserta</DialogTitle>
            <DialogDescription>
              {attendanceEvent?.title} ({participants.length} peserta terdaftar)
            </DialogDescription>
          </DialogHeader>

          {loadingAttendance ? (
            <div className="py-8 text-center text-sm text-slate-500">Memuat daftar peserta...</div>
          ) : participants.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Belum ada peserta yang mendaftar pada acara ini.
            </p>
          ) : (
            <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
              {participants.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{p.full_name}</p>
                    <p className="text-xs text-slate-500">
                      Daftar: {formatWibDateTime(p.joined_at)}
                    </p>
                  </div>
                  {p.status === "checked_in" ? (
                    <Badge variant="default">
                      <CheckCircle2 className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                      Checked-In
                    </Badge>
                  ) : (
                    <Button
                      size="sm"
                      disabled={checkingInUserId === p.user_id}
                      onClick={() =>
                        attendanceEvent && void handleCheckIn(attendanceEvent.id, p.user_id)
                      }
                    >
                      {checkingInUserId === p.user_id ? "Memproses..." : "Check-In"}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
