import { Suspense } from "react";
import { connection } from "next/server";
import { getEventLpjSummary, listMyOfficialEvents } from "@/actions/operator";
import { OperatorDashboardClient } from "@/components/dashboard/OperatorDashboardClient";
import { Skeleton } from "@/components/ui/skeleton";

async function OperatorContent() {
  await connection();
  const eventsRes = await listMyOfficialEvents();
  const events = eventsRes.data ?? [];

  const summaries = await Promise.all(events.slice(0, 10).map((e) => getEventLpjSummary(e.id)));
  const totalParticipants = summaries.reduce(
    (acc, s) => acc + (s.data?.totalRegistered ?? 0),
    0,
  );
  const totalWeightKg = summaries.reduce((acc, s) => acc + (s.data?.totalWeightKg ?? 0), 0);

  return (
    <OperatorDashboardClient
      initialEvents={events}
      stats={{
        totalEvents: events.length,
        totalParticipants,
        totalWeightKg: Number(totalWeightKg.toFixed(2)),
      }}
    />
  );
}

export default function OperatorPage() {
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
          <Skeleton className="h-80 w-full" />
        </div>
      }
    >
      <OperatorContent />
    </Suspense>
  );
}
