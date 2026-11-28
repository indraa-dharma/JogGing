import { Suspense } from "react";
import { connection } from "next/server";
import {
  adminGetCityWasteHeatmap,
  adminGetMonthlyAuditTop15,
  adminListDropOffPoints,
  adminListPendingAccounts,
} from "@/actions/admin";
import { listEvents } from "@/actions/community";
import { AdminDashboardClient } from "@/components/dashboard/AdminDashboardClient";
import { Skeleton } from "@/components/ui/skeleton";
import { getWibDateParts } from "@/lib/geo";

async function AdminContent() {
  await connection();
  const currentPeriod = getWibDateParts().periodMonth;

  const [pinsRes, pendingRes, auditRes, heatmapRes, eventsRes] = await Promise.all([
    adminListDropOffPoints(),
    adminListPendingAccounts(),
    adminGetMonthlyAuditTop15(currentPeriod),
    adminGetCityWasteHeatmap(),
    listEvents(),
  ]);

  return (
    <AdminDashboardClient
      periodMonth={currentPeriod}
      initialPins={pinsRes.data ?? []}
      initialPendingAccounts={pendingRes.data ?? []}
      initialAuditTop15={auditRes.data ?? []}
      heatmapCollectionPoints={heatmapRes.data?.collectionPoints ?? []}
      heatmapWildHotspots={heatmapRes.data?.wildHotspots ?? []}
      totalEventsCount={(eventsRes.data ?? []).length}
    />
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-12 w-80" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Skeleton className="h-96 w-full" />
            <Skeleton className="h-96 w-full" />
          </div>
        </div>
      }
    >
      <AdminContent />
    </Suspense>
  );
}
