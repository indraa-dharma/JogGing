"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createOpenTrip } from "@/actions/community";
import type { MapDropOffPin } from "@/actions/map";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DIY_DISTRICTS } from "@/lib/formatters";

export function CreateOpenTripClient({ pins }: { pins: MapDropOffPin[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [districtArea, setDistrictArea] = useState<string>(DIY_DISTRICTS[0]);
  const [meetingPoint, setMeetingPoint] = useState("");
  const [dropOffId, setDropOffId] = useState<string>("NONE");
  const [date, setDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [startTimeStr, setStartTimeStr] = useState("06:00");
  const [endTimeStr, setEndTimeStr] = useState("08:30");
  const [maxQuota, setMaxQuota] = useState("25");
  const [isPending, startTransition] = useTransition();

  const selectablePins = pins.filter((p) => p.pin_category !== "wild_hotspot");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const startIso = new Date(`${date}T${startTimeStr}:00+07:00`).toISOString();
    const endIso = new Date(`${date}T${endTimeStr}:00+07:00`).toISOString();

    startTransition(async () => {
      const res = await createOpenTrip({
        title,
        description: description.trim() || undefined,
        districtArea,
        meetingPoint,
        dropOffId: dropOffId === "NONE" ? undefined : dropOffId,
        startTime: startIso,
        endTime: endIso,
        maxQuota: Number(maxQuota) || 25,
      });

      if (res.error || !res.data) {
        toast.error(res.error ?? "Gagal membuat Open Trip.");
        return;
      }

      toast.success("Open Trip berhasil diterbitkan.");
      router.push(`/community/${res.data.id}`);
      router.refresh();
    });
  };

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-3.5">
        <Button asChild variant="ghost" size="icon-sm" aria-label="Kembali ke komunitas">
          <Link href="/community">
            <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </Link>
        </Button>
        <div>
          <h1 className="text-base font-extrabold text-slate-900">Buat Open Trip Mandiri</h1>
          <p className="text-xs text-slate-500">Ajak pelari Jogja membersihkan rute favoritmu</p>
        </div>
      </header>

      <main className="p-4">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="ot-title" className="text-sm font-semibold text-slate-800">
              Judul Acara
            </label>
            <Input
              id="ot-title"
              required
              minLength={3}
              placeholder="Contoh: Plogging Pagi Boulevard UGM 5K"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-3 space-y-1.5 sm:col-span-1">
              <label htmlFor="ot-date" className="text-sm font-semibold text-slate-800">
                Tanggal
              </label>
              <Input
                id="ot-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="col-span-3 grid grid-cols-2 gap-2 sm:col-span-2">
              <div className="space-y-1.5">
                <label htmlFor="ot-start" className="text-sm font-semibold text-slate-800">
                  Mulai (WIB)
                </label>
                <Input
                  id="ot-start"
                  type="time"
                  required
                  value={startTimeStr}
                  onChange={(e) => setStartTimeStr(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ot-end" className="text-sm font-semibold text-slate-800">
                  Selesai (WIB)
                </label>
                <Input
                  id="ot-end"
                  type="time"
                  required
                  value={endTimeStr}
                  onChange={(e) => setEndTimeStr(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-800">Kabupaten / Kota DIY</label>
            <Select value={districtArea} onValueChange={setDistrictArea}>
              <SelectTrigger aria-label="Pilih wilayah kabupaten atau kota DIY">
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

          <div className="space-y-1.5">
            <label htmlFor="ot-meeting" className="text-sm font-semibold text-slate-800">
              Titik Kumpul (Start)
            </label>
            <Input
              id="ot-meeting"
              required
              minLength={3}
              placeholder="Contoh: Pintu Selatan Grha Sabha Pramana UGM"
              value={meetingPoint}
              onChange={(e) => setMeetingPoint(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-800">
              Pin Drop-Off Finis (Database DIY)
            </label>
            <Select value={dropOffId} onValueChange={setDropOffId}>
              <SelectTrigger aria-label="Pilih titik drop-off finis">
                <SelectValue placeholder="Pilih titik finis" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Tentukan saat di lokasi</SelectItem>
                {selectablePins.map((pin) => (
                  <SelectItem key={pin.id} value={pin.id}>
                    {pin.name} ({pin.wilayah_diy ?? "DIY"})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ot-quota" className="text-sm font-semibold text-slate-800">
              Batas Kuota Peserta
            </label>
            <Input
              id="ot-quota"
              type="number"
              min={2}
              max={500}
              required
              value={maxQuota}
              onChange={(e) => setMaxQuota(e.target.value)}
              className="tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ot-desc" className="text-sm font-semibold text-slate-800">
              Catatan Rute &amp; Perlengkapan (Opsional)
            </label>
            <Textarea
              id="ot-desc"
              placeholder="Contoh: Bawa botol minum sendiri, pace santai 7:30/km, fokus botol PET sepanjang rute."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={isPending}>
            {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{isPending ? "Menerbitkan..." : "Terbitkan Open Trip"}</span>
          </Button>
        </form>
      </main>
    </div>
  );
}
