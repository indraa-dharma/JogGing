import { Suspense } from "react";
import { connection } from "next/server";
import { getActiveMapPins } from "@/actions/map";
import { DropOffMapView } from "@/components/map/DropOffMapView";
import { Skeleton } from "@/components/ui/skeleton";

async function MapContent() {
  await connection();
  const res = await getActiveMapPins();
  return <DropOffMapView initialPins={res.data ?? []} />;
}

export default function MapPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[calc(100vh-4rem)] flex-col gap-3 p-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="flex-1 w-full" />
        </div>
      }
    >
      <MapContent />
    </Suspense>
  );
}
