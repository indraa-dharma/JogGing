"use client";

import { useEffect, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import {
  Check,
  Clock,
  Copy,
  Crown,
  Gift,
  Medal,
  Package,
  ShieldCheck,
  Ticket,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { updateMyRewardShipping, type PublicRewardShowcase } from "@/actions/leaderboard";
import { EmptyState } from "@/components/shared/EmptyState";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getNextMonthlyResetCountdown } from "@/lib/calculators";
import { formatNumberId, formatPeriodMonthId, getInitials } from "@/lib/formatters";
import type { Database } from "@/types/database.types";

type LeaderboardRow = Database["public"]["Functions"]["get_monthly_leaderboard"]["Returns"][number];
type MyRankRow = Database["public"]["Functions"]["get_my_leaderboard_rank"]["Returns"][number];
type MyRewardRow = Database["public"]["Functions"]["get_my_rewards"]["Returns"][number];

interface LeaderboardClientProps {
  currentUserId: string;
  currentUserName: string;
  leaderboard: LeaderboardRow[];
  myRank: MyRankRow | null;
  rewardsShowcase: PublicRewardShowcase[];
  myRewards: MyRewardRow[];
}

const RANK_TIER_LABELS: Record<string, string> = {
  "1": "Juara 1",
  "2": "Juara 2",
  "3": "Juara 3",
  "4-10": "Peringkat 4-10",
};

export function LeaderboardClient({
  currentUserId,
  currentUserName,
  leaderboard,
  myRank,
  rewardsShowcase,
  myRewards,
}: LeaderboardClientProps) {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "rewards" ? "rewards" : "ranking";
  const [tab, setTab] = useState<"ranking" | "rewards">(initialTab);
  const [countdown, setCountdown] = useState(() => getNextMonthlyResetCountdown());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [shippingInputs, setShippingInputs] = useState<Record<string, string>>({});
  const [savedShippingIds, setSavedShippingIds] = useState<Set<string>>(new Set());
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(getNextMonthlyResetCountdown());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const top3 = leaderboard.slice(0, 3);
  const rest = leaderboard.slice(3);

  const handleCopyVoucher = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      toast.success("Kode voucher disalin.");
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast.error("Gagal menyalin kode voucher.");
    }
  };

  const handleSaveShipping = (auditId: string) => {
    const shippingInfo = (shippingInputs[auditId] ?? "").trim();
    if (shippingInfo.length < 5) {
      toast.error("Isi alamat pengiriman atau info pengambilan minimal 5 karakter.");
      return;
    }
    startTransition(async () => {
      const res = await updateMyRewardShipping({ auditId, shippingInfo });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      setSavedShippingIds((prev) => new Set(prev).add(auditId));
      toast.success("Alamat pengiriman hadiah berhasil disimpan.");
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">Klasemen DIY</h1>
            <p className="text-xs font-medium text-slate-500">
              Periode {formatPeriodMonthId(countdown.currentPeriodMonth)}
            </p>
          </div>
          <Badge variant="amber" className="tabular-nums">
            <Clock className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
            {countdown.days}h {String(countdown.hours).padStart(2, "0")}j
          </Badge>
        </div>
      </header>

      <main className="px-4 py-4">
        <Tabs value={tab} onValueChange={(v) => setTab(v as "ranking" | "rewards")}>
          <TabsList>
            <TabsTrigger value="ranking">Papan Peringkat</TabsTrigger>
            <TabsTrigger value="rewards">Hadiah &amp; Saya</TabsTrigger>
          </TabsList>

          {/* TAB 1: LEADERBOARD */}
          <TabsContent value="ranking" className="space-y-4">
            {leaderboard.length === 0 ? (
              <EmptyState
                icon={Trophy}
                title="Belum ada poin tercatat bulan ini"
                description="Mulai sesi plogging dan setor sampah terverifikasi untuk menjadi yang pertama di klasemen DIY."
                actionLabel="Mulai Plogging"
                actionHref="/tracker"
              />
            ) : (
              <>
                {/* Top 3 Podium */}
                <section aria-label="Podium 3 besar DIY" className="grid grid-cols-3 items-end gap-2 pt-2">
                  {[top3[1], top3[0], top3[2]].map((entry, idx) => {
                    if (!entry) return <div key={`empty-podium-${idx}`} />;
                    const isFirst = entry.rank === 1;
                    const isSecond = entry.rank === 2;
                    return (
                      <div
                        key={entry.user_id}
                        className={`flex flex-col items-center rounded-2xl border bg-white px-2 py-3.5 text-center ${
                          isFirst
                            ? "border-amber-300 bg-amber-50/40 pb-5"
                            : "border-slate-200"
                        }`}
                      >
                        <div
                          className={`mb-2 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold ${
                            isFirst
                              ? "bg-amber-500 text-white"
                              : isSecond
                                ? "bg-slate-400 text-white"
                                : "bg-amber-700 text-white"
                          }`}
                        >
                          {isFirst ? (
                            <Crown className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                          ) : (
                            entry.rank
                          )}
                        </div>
                        <Avatar className={isFirst ? "h-12 w-12" : "h-10 w-10"}>
                          {entry.avatar_url && (
                            <AvatarImage src={entry.avatar_url} alt={entry.full_name} />
                          )}
                          <AvatarFallback>{getInitials(entry.full_name)}</AvatarFallback>
                        </Avatar>
                        <p className="mt-2 w-full truncate text-xs font-bold text-slate-900">
                          {entry.full_name}
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-emerald-600 tabular-nums">
                          {formatNumberId(entry.monthly_points)}
                        </p>
                        <p className="text-[10px] text-slate-500">poin</p>
                      </div>
                    );
                  })}
                </section>

                {/* Top 4 - 50 List */}
                <Card>
                  <CardContent className="divide-y divide-slate-100 p-0">
                    {rest.map((row) => {
                      const isMe = row.user_id === currentUserId;
                      return (
                        <div
                          key={row.user_id}
                          className={`flex items-center justify-between gap-3 px-4 py-3 ${
                            isMe ? "bg-emerald-50/70" : ""
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="w-7 text-center text-xs font-extrabold text-slate-500 tabular-nums">
                              #{row.rank}
                            </span>
                            <Avatar className="h-9 w-9">
                              {row.avatar_url && (
                                <AvatarImage src={row.avatar_url} alt={row.full_name} />
                              )}
                              <AvatarFallback>{getInitials(row.full_name)}</AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="flex items-center gap-1 truncate text-sm font-bold text-slate-900">
                                <span className="truncate">{row.full_name}</span>
                                {row.has_vest && (
                                  <ShieldCheck
                                    className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                                    strokeWidth={2}
                                    aria-label="Pengguna Plogging Vest"
                                  />
                                )}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums">
                                {formatNumberId(Number(row.lifetime_weight_kg), 1)} kg sampah •{" "}
                                {formatNumberId(Number(row.lifetime_co2_kg), 1)} kg CO2e
                              </p>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                              {formatNumberId(row.monthly_points)}
                            </p>
                            <p className="text-[10px] text-slate-500">poin</p>
                          </div>
                        </div>
                      );
                    })}
                    {rest.length === 0 && (
                      <p className="px-4 py-6 text-center text-xs text-slate-500">
                        Peringkat 4 hingga 50 akan terisi seiring bertambahnya pelari aktif bulan ini.
                      </p>
                    )}
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>

          {/* TAB 2: REWARDS & MY REWARDS */}
          <TabsContent value="rewards" className="space-y-5">
            <section className="space-y-2.5">
              <h2 className="text-sm font-bold text-slate-900">Etalase Monthly Prize Pool</h2>
              {rewardsShowcase.length === 0 ? (
                <EmptyState
                  icon={Gift}
                  title="Etalase hadiah bulan ini segera diumumkan"
                  description="Mitra CSR dan sponsor lokal sedang memperbarui daftar hadiah untuk Top 10 DIY."
                />
              ) : (
                <div className="space-y-2.5">
                  {rewardsShowcase.map((rw) => (
                    <Card key={rw.id}>
                      <CardContent className="flex items-center gap-3 p-4">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                          {rw.reward_type === "physical_item" ? (
                            <Package className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <Ticket className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <Badge variant={rw.rank_tier === "1" ? "amber" : "sky"}>
                              {RANK_TIER_LABELS[rw.rank_tier] ?? `Tier ${rw.rank_tier}`}
                            </Badge>
                            <span className="text-[11px] text-slate-500">
                              {rw.reward_type === "physical_item" ? "Hadiah Fisik" : "Voucher Digital"}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-bold text-slate-900">{rw.reward_title}</p>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2.5">
              <h2 className="text-sm font-bold text-slate-900">Kotak Hadiah Saya (My Rewards)</h2>
              {myRewards.length === 0 ? (
                <EmptyState
                  icon={Medal}
                  title="Belum ada hadiah yang disahkan"
                  description="Masuk ke Top 10 di akhir bulan. Setelah audit 24 jam selesai oleh Super Admin, hadiah atau kode voucher muncul di sini."
                />
              ) : (
                <div className="space-y-3">
                  {myRewards.map((item) => {
                    const isSaved =
                      savedShippingIds.has(item.audit_id) || Boolean(item.shipping_info);
                    return (
                      <Card key={item.audit_id} className="border-emerald-200">
                        <CardContent className="space-y-3 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <Badge variant="emeraldSolid">
                                Peringkat #{item.final_rank} • {item.period_month}
                              </Badge>
                              <p className="mt-1.5 text-sm font-bold text-slate-900">
                                {item.reward_title ?? "Hadiah Pemenang Top 10"}
                              </p>
                            </div>
                            <span className="text-xs font-bold text-emerald-700 tabular-nums">
                              {formatNumberId(item.snapshot_points)} poin
                            </span>
                          </div>

                          {item.reward_type === "digital_voucher" && item.voucher_code && (
                            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                              <code className="font-mono text-sm font-bold text-slate-900">
                                {item.voucher_code}
                              </code>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void handleCopyVoucher(item.audit_id, item.voucher_code)
                                }
                              >
                                {copiedId === item.audit_id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" strokeWidth={2} />
                                )}
                                <span>{copiedId === item.audit_id ? "Disalin" : "Salin"}</span>
                              </Button>
                            </div>
                          )}

                          {item.reward_type === "physical_item" && (
                            <div className="space-y-2">
                              <label
                                htmlFor={`ship-${item.audit_id}`}
                                className="text-xs font-semibold text-slate-700"
                              >
                                Alamat Pengiriman / Pengambilan di Jogja
                              </label>
                              <div className="flex gap-2">
                                <Input
                                  id={`ship-${item.audit_id}`}
                                  placeholder="Tulis alamat lengkap atau nomor WhatsApp"
                                  value={
                                    shippingInputs[item.audit_id] ?? item.shipping_info ?? ""
                                  }
                                  onChange={(e) =>
                                    setShippingInputs((prev) => ({
                                      ...prev,
                                      [item.audit_id]: e.target.value,
                                    }))
                                  }
                                />
                                <Button
                                  size="sm"
                                  disabled={isPending}
                                  onClick={() => handleSaveShipping(item.audit_id)}
                                >
                                  Simpan
                                </Button>
                              </div>
                              {isSaved && (
                                <p className="text-[11px] font-medium text-emerald-700">
                                  Info pengiriman tersimpan untuk tim logistik JogGing.
                                </p>
                              )}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>
          </TabsContent>
        </Tabs>
      </main>

      {/* Sticky Rank Bar fixed above Bottom Nav */}
      <div className="fixed bottom-16 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 px-3 pb-2">
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-white shadow-lg">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-300">Posisi Anda Saat Ini</p>
            <p className="truncate text-sm font-extrabold tabular-nums">
              {myRank?.rank ? `#${myRank.rank}` : "Belum masuk"} • {currentUserName}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm font-extrabold text-emerald-400 tabular-nums">
              {formatNumberId(myRank?.monthly_points ?? 0)} poin
            </p>
            <p className="text-[11px] text-slate-300 tabular-nums">
              {myRank && myRank.points_to_top_10 > 0
                ? `+${formatNumberId(myRank.points_to_top_10)} ke Top 10`
                : "Di dalam Top 10"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
