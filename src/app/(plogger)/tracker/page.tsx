import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentProfile } from "@/actions/auth";
import { listEvents } from "@/actions/community";
import { getActiveMapPins } from "@/actions/map";
import { PloggingTrackerClient } from "@/components/tracker/PloggingTrackerClient";
import { Skeleton } from "@/components/ui/skeleton";

async function TrackerContent() {
  await connection();
  const [profileRes, pinsRes, eventsRes] = await Promise.all([
    getCurrentProfile(),
    getActiveMapPins(),
    listEvents({ eventType: "official_event", upcomingOnly: true }),
  ]);

  if (profileRes.error || !profileRes.data) {
    redirect("/login");
  }

  return (
    <PloggingTrackerClient
      pins={pinsRes.data ?? []}
      events={eventsRes.data ?? []}
      hasVest={profileRes.data.has_vest}
    />
  );
}

export default function TrackerPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 p-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
          <div className="grid grid-cols-3 gap-2.5">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
          <Skeleton className="h-12 w-full" />
        </div>
      }
    >
      <TrackerContent />
    </Suspense>
  );
}
