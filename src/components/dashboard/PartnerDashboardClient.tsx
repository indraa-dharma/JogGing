"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Coffee,
  Download,
  Leaf,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Recycle,
  Ticket,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createPartnerReward,
  deletePartnerReward,
  proposePartnerDropOff,
  updatePartnerDropOff,
} from "@/actions/partner";
import { exportPartnerEsgPdf, type PartnerEsgPayload } from "@/components/pdf/pdf-exporters";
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
import {
  DIY_DISTRICTS,
  formatNumberId,
  formatOpenDays,
  formatTimeShort,
} from "@/lib/formatters";
import { getWibDateParts } from "@/lib/geo";
import { cn } from "@/lib/utils";
import type { Database } from "@/types/database.types";

type DropOffRow = Database["public"]["Tables"]["drop_off_points"]["Row"];
type RewardRow = Database["public"]["Tables"]["rewards"]["Row"];

const DAY_PILLS = [
  { d: 1, label: "Sen" },
  { d: 2, label: "Sel" },
  { d: 3, label: "Rab" },
  { d: 4, label: "Kam" },
  { d: 5, label: "Jum" },
  { d: 6, label: "Sab" },
  { d: 7, label: "Min" },
];

export function PartnerDashboardClient({
  esg,
  initialDropOffs,
  initialRewards,
}: {
  esg: PartnerEsgPayload;
  initialDropOffs: DropOffRow[];
  initialRewards: RewardRow[];
}) {
  const router = useRouter();
  const [dropOffs, setDropOffs] = useState<DropOffRow[]>(initialDropOffs);
  const [rewards, setRewards] = useState<RewardRow[]>(initialRewards);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Add Drop-Off Modal
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [editingPin, setEditingPin] = useState<DropOffRow | null>(null);
  const [pinName, setPinName] = useState("");
  const [pinAddress, setPinAddress] = useState("");
  const [pinCategory, setPinCategory] = useState<"mitra_kafe" | "bank_sampah">("mitra_kafe");
  const [pinDistrict, setPinDistrict] = useState<string>(DIY_DISTRICTS[0]);
  const [pinLat, setPinLat] = useState("-7.782889");
  const [pinLng, setPinLng] = useState("110.367083");
  const [pinOpenDays, setPinOpenDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [pinOpenTime, setPinOpenTime] = useState("08:00");
  const [pinCloseTime, setPinCloseTime] = useState("20:00");
  const [pinPhone, setPinPhone] = useState("");
  const [pinNotes, setPinNotes] = useState("");
  const [isSavingPin, startPinTransition] = useTransition();

  // Add Voucher/Reward Modal
  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [rwPeriod, setRwPeriod] = useState(() => getWibDateParts().periodMonth);
  const [rwTier, setRwTier] = useState<"1" | "2" | "3" | "4-10">("4-10");
  const [rwType, setRwType] = useState<"digital_voucher" | "physical_item">("digital_voucher");
  const [rwTitle, setRwTitle] = useState("");
  const [rwCode, setRwCode] = useState("");
  const [isSavingReward, startRewardTransition] = useTransition();

  const toggleDay = (day: number) => {
    setPinOpenDays((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day].sort((a, b) => a - b),
    );
  };

  const openNewPinModal = () => {
    setEditingPin(null);
    setPinName("");
    setPinAddress("");
    setPinCategory("mitra_kafe");
    setPinDistrict(DIY_DISTRICTS[0]);
    setPinOpenDays([1, 2, 3, 4, 5, 6, 7]);
    setPinOpenTime("08:00");
    setPinCloseTime("20:00");
    setPinPhone("");
    setPinNotes("");
    setPinModalOpen(true);
  };

  const openEditPinModal = (pin: DropOffRow) => {
    setEditingPin(pin);
    setPinName(pin.name);
    setPinAddress(pin.address ?? "");
    setPinCategory(pin.pin_category === "bank_sampah" ? "bank_sampah" : "mitra_kafe");
    setPinDistrict(pin.wilayah_diy ?? DIY_DISTRICTS[0]);
    setPinOpenDays(pin.open_days);
    setPinOpenTime(formatTimeShort(pin.open_time));
    setPinCloseTime(formatTimeShort(pin.close_time));
    setPinPhone(pin.contact_phone ?? "");
    setPinNotes(pin.operational_notes ?? "");
    setPinModalOpen(true);
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    startPinTransition(async () => {
      if (editingPin) {
        const res = await updatePartnerDropOff({
          dropOffId: editingPin.id,
          name: pinName,
          address: pinAddress,
          openDays: pinOpenDays,
          openTime: `${pinOpenTime}:00`,
          closeTime: `${pinCloseTime}:00`,
          contactPhone: pinPhone.trim() || null,
          operationalNotes: pinNotes.trim() || null,
        });
        if (res.error || !res.data) {
          toast.error(res.error ?? "Gagal memperbarui titik mitra.");
          return;
        }
        setDropOffs((prev) => prev.map((p) => (p.id === res.data!.id ? res.data! : p)));
        toast.success("Jadwal & detail titik mitra diperbarui.");
        setPinModalOpen(false);
        return;
      }

      const res = await proposePartnerDropOff({
        name: pinName,
        address: pinAddress,
        pinCategory,
        latitude: Number(pinLat),
        longitude: Number(pinLng),
        acceptedWaste: pinCategory === "mitra_kafe" ? "pet_only" : "all",
        openDays: pinOpenDays,
        openTime: `${pinOpenTime}:00`,
        closeTime: `${pinCloseTime}:00`,
        wilayahDiy: pinDistrict,
        contactPhone: pinPhone.trim() || undefined,
        operationalNotes: pinNotes.trim() || undefined,
      });

      if (res.error || !res.data) {
        toast.error(res.error ?? "Gagal mengajukan titik mitra.");
        return;
      }

      setDropOffs((prev) => [res.data!, ...prev]);
      toast.success("Pengajuan titik mitra terkirim. Menunggu aktivasi Super Admin.");
      setPinModalOpen(false);
      router.refresh();
    });
  };

  const handleCreateReward = (e: React.FormEvent) => {
    e.preventDefault();
    startRewardTransition(async () => {
      const res = await createPartnerReward({
        periodMonth: rwPeriod,
        rankTier: rwTier,
        rewardType: rwType,
        rewardTitle: rwTitle,
        voucherCode: rwCode.trim() || undefined,
      });
      if (res.error || !res.data) {
        toast.error(res.error ?? "Gagal menambahkan hadiah/voucher.");
        return;
      }
      setRewards((prev) => [
        { ...res.data!, voucher_code: rwCode.trim() || null },
        ...prev,
      ]);
      toast.success("Voucher / hadiah Zero-Cost Barter berhasil ditambahkan.");
      setRewardModalOpen(false);
      setRwTitle("");
      setRwCode("");
      router.refresh();
    });
  };

  const handleDeleteReward = async (rewardId: string) => {
    const res = await deletePartnerReward(rewardId);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setRewards((prev) => prev.filter((r) => r.id !== rewardId));
    toast.info("Voucher / hadiah dihapus.");
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportPartnerEsgPdf(esg);
      toast.success("Laporan ESG & Reduksi Karbon (PDF) berhasil diunduh.");
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Portal Mitra Bisnis &amp; ESG
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Pantau dampak sirkular, kelola titik drop-off mitra, voucher barter, dan ekspor laporan ESG.
          </p>
        </div>
        <Button size="lg" onClick={() => void handleExportPdf()} disabled={exportingPdf}>
          {exportingPdf ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          )}
          <span>Export Laporan ESG (PDF)</span>
        </Button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold text-slate-500">Total Sampah Terkelola</p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900 tabular-nums">
                {formatNumberId(esg.totalWeightKg, 2)}{" "}
                <span className="text-sm font-semibold text-slate-500">kg</span>
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                PET {formatNumberId(esg.petWeightKg, 2)} kg • Campuran{" "}
                {formatNumberId(esg.mixedWeightKg, 2)} kg
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Recycle className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold text-slate-500">Reduksi Emisi Karbon</p>
              <p className="mt-1 text-3xl font-extrabold text-teal-700 tabular-nums">
                {formatNumberId(esg.totalCo2ReducedKg, 2)}{" "}
                <span className="text-sm font-semibold text-slate-500">kg CO2e</span>
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                Dari {formatNumberId(esg.totalSessions)} sesi setoran valid
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Leaf className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold text-slate-500">Voucher &amp; Hadiah Barter</p>
              <p className="mt-1 text-3xl font-extrabold text-sky-600 tabular-nums">
                {formatNumberId(rewards.length)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Program Monthly Prize Pool aktif</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Ticket className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Two Parallel Panels: Drop-Off Points & Vouchers */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Panel 1: Partner Drop-Off Points */}
        <Card id="titik-mitra">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Titik Drop-Off Mitra</CardTitle>
              <p className="mt-0.5 text-xs text-slate-500">
                Pin Biru Kafe wajib khusus Botol PET Bersih (pet_only).
              </p>
            </div>
            <Button size="sm" onClick={openNewPinModal}>
              <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Tambah Titik</span>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {dropOffs.length === 0 ? (
              <EmptyState
                icon={MapPin}
                title="Belum ada titik drop-off terdaftar"
                description="Daftarkan lokasi kafe atau bank sampah Anda agar muncul di peta pelari DIY."
                actionLabel="Ajukan Titik Mitra"
                onAction={openNewPinModal}
              />
            ) : (
              dropOffs.map((pin) => (
                <div
                  key={pin.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={pin.pin_category === "mitra_kafe" ? "sky" : "default"}>
                        {pin.pin_category === "mitra_kafe" ? (
                          <>
                            <Coffee className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                            Pin Biru • PET Only
                          </>
                        ) : (
                          "Pin Hijau • Bank Sampah"
                        )}
                      </Badge>
                      <Badge variant={pin.is_active ? "emeraldSolid" : "amber"}>
                        {pin.is_active ? "Aktif" : "Menunggu Admin"}
                      </Badge>
                    </div>
                    <p className="truncate text-sm font-bold text-slate-900">{pin.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatOpenDays(pin.open_days)} • {formatTimeShort(pin.open_time)}-
                      {formatTimeShort(pin.close_time)} WIB
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openEditPinModal(pin)}
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Panel 2: Vouchers & Monthly Prize Pool */}
        <Card id="voucher">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Voucher &amp; Monthly Prize Pool</CardTitle>
              <p className="mt-0.5 text-xs text-slate-500">
                Kelola voucher Zero-Cost Barter &amp; hadiah fisik untuk pemenang bulanan DIY.
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setRewardModalOpen(true)}>
              <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Tambah Voucher</span>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {rewards.length === 0 ? (
              <EmptyState
                icon={Ticket}
                title="Belum ada voucher atau hadiah"
                description="Tambahkan kode voucher promo Zero-Cost Barter untuk ditampilkan di etalase Top 10."
                actionLabel="Tambah Voucher"
                onAction={() => setRewardModalOpen(true)}
              />
            ) : (
              rewards.map((rw) => (
                <div
                  key={rw.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="amber">Tier {rw.rank_tier}</Badge>
                      <Badge variant="outline">{rw.period_month}</Badge>
                    </div>
                    <p className="mt-1 truncate text-sm font-bold text-slate-900">
                      {rw.reward_title}
                    </p>
                    {rw.voucher_code && (
                      <code className="mt-0.5 inline-block font-mono text-xs font-semibold text-sky-700">
                        Kode: {rw.voucher_code}
                      </code>
                    )}
                  </div>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Hapus ${rw.reward_title}`}
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                    onClick={() => void handleDeleteReward(rw.id)}
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal: Propose / Edit Partner Drop-Off */}
      <Dialog open={pinModalOpen} onOpenChange={setPinModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingPin ? "Edit Jadwal Titik Mitra" : "Ajukan Titik Drop-Off Mitra"}
            </DialogTitle>
            <DialogDescription>
              Kafe mitra otomatis ditetapkan ke kategori Khusus Botol PET Bersih (pet_only) demi higienitas.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePin} className="space-y-3.5">
            {!editingPin && (
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Kategori Titik</label>
                <Select
                  value={pinCategory}
                  onValueChange={(v) => setPinCategory(v as "mitra_kafe" | "bank_sampah")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mitra_kafe">
                      Mitra Kafe / Running Spot (Pin Biru • Wajib PET Only)
                    </SelectItem>
                    <SelectItem value="bank_sampah">
                      Bank Sampah / TPS3R (Pin Hijau • PET &amp; Campuran)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="p-name" className="text-xs font-bold text-slate-800">
                Nama Titik Mitra
              </label>
              <Input
                id="p-name"
                required
                placeholder="Contoh: Kopi Nalar Jogja"
                value={pinName}
                onChange={(e) => setPinName(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="p-addr" className="text-xs font-bold text-slate-800">
                Alamat Lengkap
              </label>
              <Input
                id="p-addr"
                required
                placeholder="Jl. Kaliurang KM 5, Sleman, DIY"
                value={pinAddress}
                onChange={(e) => setPinAddress(e.target.value)}
              />
            </div>

            {!editingPin && (
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-800">Wilayah</label>
                  <Select value={pinDistrict} onValueChange={setPinDistrict}>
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
                  <label htmlFor="p-lat" className="text-xs font-bold text-slate-800">
                    Latitude
                  </label>
                  <Input
                    id="p-lat"
                    type="number"
                    step="0.000001"
                    required
                    value={pinLat}
                    onChange={(e) => setPinLat(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="p-lng" className="text-xs font-bold text-slate-800">
                    Longitude
                  </label>
                  <Input
                    id="p-lng"
                    type="number"
                    step="0.000001"
                    required
                    value={pinLng}
                    onChange={(e) => setPinLng(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <p className="text-xs font-bold text-slate-800">Hari Operasional</p>
              <div className="grid grid-cols-7 gap-1">
                {DAY_PILLS.map((item) => {
                  const active = pinOpenDays.includes(item.d);
                  return (
                    <button
                      key={item.d}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleDay(item.d)}
                      className={cn(
                        "h-9 rounded-lg border text-xs font-bold transition-colors",
                        active
                          ? "border-emerald-500 bg-emerald-500 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600",
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor="p-open" className="text-xs font-bold text-slate-800">
                  Jam Buka (WIB)
                </label>
                <Input
                  id="p-open"
                  type="time"
                  required
                  value={pinOpenTime}
                  onChange={(e) => setPinOpenTime(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="p-close" className="text-xs font-bold text-slate-800">
                  Jam Tutup (WIB)
                </label>
                <Input
                  id="p-close"
                  type="time"
                  required
                  value={pinCloseTime}
                  onChange={(e) => setPinCloseTime(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor="p-phone" className="text-xs font-bold text-slate-800">
                  Kontak Telepon (Opsional)
                </label>
                <Input
                  id="p-phone"
                  placeholder="0812-xxxx-xxxx"
                  value={pinPhone}
                  onChange={(e) => setPinPhone(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="p-notes" className="text-xs font-bold text-slate-800">
                  Catatan Operasional
                </label>
                <Input
                  id="p-notes"
                  placeholder="Letak keranjang PET di teras depan"
                  value={pinNotes}
                  onChange={(e) => setPinNotes(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setPinModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isSavingPin}>
                {isSavingPin ? "Menyimpan..." : editingPin ? "Simpan Perubahan" : "Ajukan Titik"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Create Partner Reward / Voucher */}
      <Dialog open={rewardModalOpen} onOpenChange={setRewardModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Voucher / Hadiah Prize Pool</DialogTitle>
            <DialogDescription>
              Skema Zero-Cost Barter untuk apresiasi Top 10 pelari DIY bulanan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateReward} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor="rw-period" className="text-xs font-bold text-slate-800">
                  Periode (YYYY-MM)
                </label>
                <Input
                  id="rw-period"
                  required
                  pattern="\d{4}-\d{2}"
                  value={rwPeriod}
                  onChange={(e) => setRwPeriod(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Tier Peringkat</label>
                <Select value={rwTier} onValueChange={(v) => setRwTier(v as "1" | "2" | "3" | "4-10")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Juara 1</SelectItem>
                    <SelectItem value="2">Juara 2</SelectItem>
                    <SelectItem value="3">Juara 3</SelectItem>
                    <SelectItem value="4-10">Peringkat 4-10</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-800">Tipe Hadiah</label>
              <Select
                value={rwType}
                onValueChange={(v) => setRwType(v as "digital_voucher" | "physical_item")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="digital_voucher">Voucher Digital</SelectItem>
                  <SelectItem value="physical_item">Hadiah Fisik</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label htmlFor="rw-title" className="text-xs font-bold text-slate-800">
                Nama Hadiah / Promo
              </label>
              <Input
                id="rw-title"
                required
                placeholder="Contoh: Voucher Kopi Gratis + Diskon 20% Kafe Mitra"
                value={rwTitle}
                onChange={(e) => setRwTitle(e.target.value)}
              />
            </div>

            {rwType === "digital_voucher" && (
              <div className="space-y-1">
                <label htmlFor="rw-code" className="text-xs font-bold text-slate-800">
                  Kode Voucher Digital
                </label>
                <Input
                  id="rw-code"
                  placeholder="Contoh: JOGGING-KOPI25"
                  value={rwCode}
                  onChange={(e) => setRwCode(e.target.value.toUpperCase())}
                  className="font-mono uppercase"
                />
              </div>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => setRewardModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isSavingReward}>
                {isSavingReward ? "Menyimpan..." : "Simpan Hadiah"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
