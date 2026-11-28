import { Suspense } from "react";
import { connection } from "next/server";
import {
  getPartnerEsgMetrics,
  listMyPartnerDropOffs,
  listMyPartnerRewards,
} from "@/actions/partner";
import { PartnerDashboardClient } from "@/components/dashboard/PartnerDashboardClient";
import { Skeleton } from "@/components/ui/skeleton";

async function PartnerContent() {
  await connection();
  const [esgRes, pinsRes, rewardsRes] = await Promise.all([
    getPartnerEsgMetrics(),
    listMyPartnerDropOffs(),
    listMyPartnerRewards(),
  ]);

  const esg = esgRes.data ?? {
    partnerName: "Mitra JogGing",
    periodMonth: "all" as const,
    totalSessions: 0,
    totalWeightKg: 0,
    petWeightKg: 0,
    mixedWeightKg: 0,
    totalCo2ReducedKg: 0,
    totalDistanceKm: 0,
    perDropOffBreakdown: [],
  };

  return (
    <PartnerDashboardClient
      esg={esg}
      initialDropOffs={pinsRes.data ?? []}
      initialRewards={rewardsRes.data ?? []}
    />
  );
}

export default function PartnerPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-12 w-72" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Skeleton className="h-80 w-full" />
            <Skeleton className="h-80 w-full" />
          </div>
        </div>
      }
    >
      <PartnerContent />
    </Suspense>
  );
}
