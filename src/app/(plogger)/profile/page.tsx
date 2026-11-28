import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentProfile } from "@/actions/auth";
import { getMyBadges } from "@/actions/leaderboard";
import { getMyPloggingSessions } from "@/actions/plogging";
import { getMyVestStatus } from "@/actions/vest";
import { ProfileClient } from "@/components/plogger/ProfileClient";
import { Skeleton } from "@/components/ui/skeleton";

async function ProfileContent() {
  await connection();
  const [profileRes, vestRes, badgesRes, sessionsRes] = await Promise.all([
    getCurrentProfile(),
    getMyVestStatus(),
    getMyBadges(),
    getMyPloggingSessions(30),
  ]);

  if (profileRes.error || !profileRes.data) {
    redirect("/login");
  }

  return (
    <ProfileClient
      profile={profileRes.data}
      vestStatus={
        vestRes.data ?? {
          hasVest: profileRes.data.has_vest,
          serialCode: null,
          claimedAt: null,
        }
      }
      badges={badgesRes.data ?? []}
      sessions={sessionsRes.data ?? []}
    />
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 p-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-36 w-full" />
          <div className="grid grid-cols-2 gap-2.5">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
