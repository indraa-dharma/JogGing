"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  Calendar,
  ChevronRight,
  Clock,
  Footprints,
  Gift,
  Leaf,
  MapPin,
  Recycle,
  ShieldCheck,
  Trophy,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { joinEvent } from "@/actions/community";
import type { PublicRewardShowcase } from "@/actions/leaderboard";
import type { MomentFeedItem } from "@/actions/moments";
import { JogGingAssistantWidget } from "@/components/plogger/JogGingAssistantWidget";
import { MomentsGallerySection } from "@/components/plogger/MomentsGallerySection";
import { JogGingLogo } from "@/components/shared/JogGingLogo";
import { EmptyState } from "@/components/shared/EmptyState";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getNextMonthlyResetCountdown } from "@/lib/calculators";
import {
  DIY_DISTRICTS,
  formatNumberId,
  formatPeriodMonthId,
  formatWibDateTime,
  getInitials,
} from "@/lib/formatters";
import type { Database } from "@/types/database.types";

type UserRow = Database["public"]["Tables"]["users"]["Row"];
type EventRow = Database["public"]["Tables"]["events"]["Row"];
type SessionRow = Database["public"]["Tables"]["plogging_sessions"]["Row"];
type MyRankRow = Database["public"]["Functions"]["get_my_leaderboard_rank"]["Returns"][number];

interface HomeDashboardClientProps {
  profile: UserRow;
  rankInfo: MyRankRow | null;
  events: EventRow[];
  rewards: PublicRewardShowcase[];
  moments: MomentFeedItem[];
  recentSessions: SessionRow[];
}

export function HomeDashboardClient({
  profile,
  rankInfo,
  events,
  rewards,
  moments,
  recentSessions,
}: HomeDashboardClientProps) {
  const [district, setDistrict] = useState<string>("ALL");
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set());
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [countdown, setCountdown] = useState(() => getNextMonthlyResetCountdown());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(getNextMonthlyResetCountdown());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const filteredEvents = useMemo(() => {
    if (district === "ALL") return events;
    return events.filter((ev) => ev.district_area === district);
  }, [events, district]);

  const firstName = profile.full_name.trim().split(/\s+/)[0] || "Pelari";

  const handleJoin = (eventId: string) => {
    setJoiningId(eventId);
    startTransition(async () => {
      const res = await joinEvent(eventId);
      setJoiningId(null);
      if (res.error) {
        if (res.error.toLowerCase().includes("duplicate") || res.error.toLowerCase().includes("unique")) {
          setJoinedIds((prev) => new Set(prev).add(eventId));
          toast.info("Anda sudah terdaftar pada agenda ini.");
          return;
        }
        toast.error(res.error);
        return;
      }
      setJoinedIds((prev) => new Set(prev).add(eventId));
      toast.success("Berhasil bergabung ke agenda plogging.");
    });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Profile Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <JogGingLogo size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-slate-900">
                Halo, {firstName}!
              </p>
              <Link
                href="/profile#vest"
                className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold"
              >
                {profile.has_vest ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-700 border border-emerald-200">
                    <ShieldCheck className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                    VEST: AKTIF +10%
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-slate-600 border border-slate-200 hover:bg-slate-200/70">
                    Hubungkan Vest
                  </span>
                )}
              </Link>
            </div>
          </div>

          <Link
            href="/profile"
            aria-label="Buka profil pelari"
            className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <Avatar className="h-10 w-10">
              {profile.avatar_url && <AvatarImage src={profile.avatar_url} alt={profile.full_name} />}
              <AvatarFallback>{getInitials(profile.full_name)}</AvatarFallback>
            </Avatar>
          </Link>
        </div>
      </header>

      <main className="space-y-5 px-4 py-4">
        {/* Monthly Points Hero Card (the single official gradient card in the app) */}
        <section
          aria-label="Ringkasan poin bulanan"
          className="rounded-2xl bg-gradient-to-br from-emerald-600 via-emerald-500 to-sky-600 p-5 text-white shadow-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-white/90">
                EcoPoints {formatPeriodMonthId(countdown.currentPeriodMonth)}
              </p>
              <p className="mt-1 text-4xl font-extrabold tracking-tight tabular-nums">
                {formatNumberId(profile.monthly_points)}
                <span className="ml-1.5 text-sm font-semibold text-white/90">poin</span>
              </p>
            </div>

            <div className="rounded-xl bg-slate-900/25 px-3 py-1.5 text-right backdrop-blur-[2px]">
              <p className="text-[11px] font-medium text-white/85">Peringkat DIY</p>
              <p className="text-base font-extrabold tabular-nums">
                {rankInfo?.rank ? `#${rankInfo.rank}` : "Belum masuk"}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900/20 px-3 py-2 text-xs font-semibold text-white">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              Reset dalam{" "}
              <span className="tabular-nums">
                {countdown.days}h {String(countdown.hours).padStart(2, "0")}j{" "}
                {String(countdown.minutes).padStart(2, "0")}m
              </span>
            </span>
            {rankInfo && rankInfo.points_to_top_10 > 0 ? (
              <span className="tabular-nums text-white/90">
                +{formatNumberId(rankInfo.points_to_top_10)} ke Top 10
              </span>
            ) : (
              <span className="text-white/90">Zona Top 10 DIY</span>
            )}
          </div>

          <div className="mt-4 flex gap-2">
            <Button
              asChild
              className="h-11 flex-1 bg-white text-slate-900 hover:bg-slate-100"
            >
              <Link href="/leaderboard?tab=rewards">
                <Trophy className="h-4 w-4 text-amber-500" strokeWidth={2} aria-hidden="true" />
                <span>Lihat Hadiah Top 10</span>
              </Link>
            </Button>
          </div>
        </section>

        {/* Permanent Lifetime Impact Grid (3 Columns) */}
        <section aria-label="Dampak permanen">
          <div className="mb-2.5 flex items-center justify-between">
            <h1 className="text-sm font-bold text-slate-900">Dampak Permanen Anda</h1>
            <span className="text-xs text-slate-500">Akumulasi seumur hidup</span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <Card>
              <CardContent className="p-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <Recycle className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </div>
                <p className="mt-2.5 text-lg font-extrabold text-slate-900 tabular-nums">
                  {formatNumberId(Number(profile.lifetime_weight_kg), 2)}
                </p>
                <p className="text-[11px] font-medium text-slate-500">Sampah (kg)</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                  <Footprints className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </div>
                <p className="mt-2.5 text-lg font-extrabold text-slate-900 tabular-nums">
                  {formatNumberId(Number(profile.lifetime_distance_km), 2)}
                </p>
                <p className="text-[11px] font-medium text-slate-500">Jarak (km)</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                  <Leaf className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </div>
                <p className="mt-2.5 text-lg font-extrabold text-slate-900 tabular-nums">
                  {formatNumberId(Number(profile.lifetime_co2_kg), 2)}
                </p>
                <p className="text-[11px] font-medium text-slate-500">CO2e (kg)</p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Partner Zero-Cost Barter Promo Strip */}
        <Link
          href="/leaderboard?tab=rewards"
          className="flex items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-white px-4 py-3 transition-colors hover:bg-sky-50/50"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Gift className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900">
                {rewards.length > 0
                  ? `${rewards.length} Hadiah Mitra Bulan Ini Aktif`
                  : "Etalase Hadiah Mitra Zero-Cost Barter"}
              </p>
              <p className="truncate text-xs text-slate-500">
                {rewards[0]?.reward_title ?? "Voucher kafe & gear lari untuk Top 10 pelari DIY"}
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" strokeWidth={2} aria-hidden="true" />
        </Link>

        {/* Galeri Momen (placed right above Agenda Plogging DIY) */}
        <MomentsGallerySection
          currentUserId={profile.id}
          currentUserShortName={firstName}
          currentUserAvatarUrl={profile.avatar_url}
          initialMoments={moments}
          recentSessions={recentSessions}
        />

        {/* Agenda DIY */}
        <section aria-label="Agenda plogging DIY" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Agenda Plogging DIY</h2>
            <Link
              href="/community"
              className="text-xs font-semibold text-emerald-600 hover:underline"
            >
              Semua Agenda
            </Link>
          </div>

          <Select value={district} onValueChange={setDistrict}>
            <SelectTrigger aria-label="Filter kabupaten atau kota DIY">
              <SelectValue placeholder="Filter wilayah DIY" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Wilayah DIY</SelectItem>
              {DIY_DISTRICTS.map((area) => (
                <SelectItem key={area} value={area}>
                  {area}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {filteredEvents.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="Belum ada agenda di wilayah ini"
              description="Coba pilih wilayah DIY lain atau buat Open Trip mandiri bersama pelari sekitar."
              actionLabel="Buat Open Trip"
              actionHref="/community/create"
            />
          ) : (
            <div className="space-y-3">
              {filteredEvents.slice(0, 6).map((ev) => {
                const isOfficial = ev.event_type === "official_event";
                const joined = joinedIds.has(ev.id);
                return (
                  <Card key={ev.id}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <Badge variant={isOfficial ? "violet" : "sky"}>
                          {isOfficial ? "Official Event" : "Open Trip"}
                        </Badge>
                        <span className="text-xs font-medium text-slate-500">{ev.district_area}</span>
                      </div>

                      <Link
                        href={`/community/${ev.id}`}
                        className="mt-2 block text-base font-bold text-slate-900 hover:text-emerald-700"
                      >
                        {ev.title}
                      </Link>

                      <div className="mt-2 space-y-1 text-xs text-slate-500">
                        <p className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span>{formatWibDateTime(ev.start_time)}</span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="truncate">{ev.meeting_point}</span>
                        </p>
                      </div>

                      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 tabular-nums">
                          <Users className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          Kuota {ev.max_quota}
                        </span>
                        <div className="flex items-center gap-2">
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/community/${ev.id}`}>Detail</Link>
                          </Button>
                          <Button
                            size="sm"
                            variant={joined ? "subtle" : "default"}
                            disabled={joined || (isPending && joiningId === ev.id)}
                            onClick={() => handleJoin(ev.id)}
                          >
                            {joined
                              ? "Terdaftar"
                              : isPending && joiningId === ev.id
                                ? "Memproses..."
                                : "Gabung"}
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Floating Chatbot AI Asisten JogGing */}
      <JogGingAssistantWidget />
    </div>
  );
}
