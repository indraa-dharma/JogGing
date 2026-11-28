import { Suspense } from "react";
import { connection } from "next/server";
import { getActiveMapPins } from "@/actions/map";
import { CreateOpenTripClient } from "@/components/community/CreateOpenTripClient";
import { Skeleton } from "@/components/ui/skeleton";

async function CreateOpenTripContent() {
  await connection();
  const res = await getActiveMapPins();
  return <CreateOpenTripClient pins={res.data ?? []} />;
}

export default function CreateOpenTripPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 p-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      }
    >
      <CreateOpenTripContent />
    </Suspense>
  );
}
