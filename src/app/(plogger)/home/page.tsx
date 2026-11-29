import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentProfile } from "@/actions/auth";
import { listEvents } from "@/actions/community";
import { getMonthlyRewardsShowcase, getMyLeaderboardRank } from "@/actions/leaderboard";
import { listMoments } from "@/actions/moments";
import { getMyPloggingSessions } from "@/actions/plogging";
import { HomeDashboardClient } from "@/components/plogger/HomeDashboardClient";
import { Skeleton } from "@/components/ui/skeleton";

async function HomeContent() {
  await connection();
  const [profileRes, rankRes, eventsRes, rewardsRes, momentsRes, sessionsRes] = await Promise.all([
    getCurrentProfile(),
    getMyLeaderboardRank(),
    listEvents({ upcomingOnly: true }),
    getMonthlyRewardsShowcase(),
    listMoments(15),
    getMyPloggingSessions(5),
  ]);

  if (profileRes.error || !profileRes.data) {
    redirect("/login");
  }

  return (
    <HomeDashboardClient
      profile={profileRes.data}
      rankInfo={rankRes.data}
      events={eventsRes.data ?? []}
      rewards={rewardsRes.data ?? []}
      moments={momentsRes.data ?? []}
      recentSessions={sessionsRes.data ?? []}
    />
  );
}

function HomeSkeleton() {
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-10 w-44" />
        <Skeleton className="h-10 w-10 rounded-full" />
      </div>
      <Skeleton className="h-44 w-full rounded-2xl" />
      <div className="grid grid-cols-3 gap-2.5">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-36 w-full" />
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}
