import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentProfile } from "@/actions/auth";
import { getEventDetail, getEventMessages } from "@/actions/community";
import { getDropOffPointById } from "@/actions/map";
import { EventDetailClient } from "@/components/community/EventDetailClient";
import { Skeleton } from "@/components/ui/skeleton";

async function EventDetailContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const [profileRes, detailRes, messagesRes] = await Promise.all([
    getCurrentProfile(),
    getEventDetail(id),
    getEventMessages(id, 100),
  ]);

  if (profileRes.error || !profileRes.data) {
    redirect("/login");
  }

  if (detailRes.error || !detailRes.data) {
    notFound();
  }

  const finishPinRes = detailRes.data.event.drop_off_id
    ? await getDropOffPointById(detailRes.data.event.drop_off_id)
    : null;

  return (
    <EventDetailClient
      currentUserId={profileRes.data.id}
      currentUserName={profileRes.data.full_name}
      event={detailRes.data.event}
      finishPin={finishPinRes?.data ?? null}
      initialParticipants={detailRes.data.participants}
      initialMessages={messagesRes.data ?? []}
    />
  );
}

export default function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 p-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      }
    >
      <EventDetailContent params={params} />
    </Suspense>
  );
}
