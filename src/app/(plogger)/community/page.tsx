import { Suspense } from "react";
import { connection } from "next/server";
import { listEvents } from "@/actions/community";
import { CommunityListClient } from "@/components/community/CommunityListClient";
import { Skeleton } from "@/components/ui/skeleton";

async function CommunityContent() {
  await connection();
  const res = await listEvents();
  return <CommunityListClient events={res.data ?? []} />;
}

export default function CommunityPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-3 p-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      }
    >
      <CommunityContent />
    </Suspense>
  );
}
