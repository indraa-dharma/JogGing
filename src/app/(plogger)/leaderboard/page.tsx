import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentProfile } from "@/actions/auth";
import {
  getMonthlyLeaderboard,
  getMonthlyRewardsShowcase,
  getMyLeaderboardRank,
  getMyRewards,
} from "@/actions/leaderboard";
import { LeaderboardClient } from "@/components/plogger/LeaderboardClient";
import { Skeleton } from "@/components/ui/skeleton";

async function LeaderboardContent() {
  await connection();
  const [profileRes, boardRes, rankRes, showcaseRes, myRewardsRes] = await Promise.all([
    getCurrentProfile(),
    getMonthlyLeaderboard(50),
    getMyLeaderboardRank(),
    getMonthlyRewardsShowcase(),
    getMyRewards(),
  ]);

  if (profileRes.error || !profileRes.data) {
    redirect("/login");
  }

  return (
    <LeaderboardClient
      currentUserId={profileRes.data.id}
      currentUserName={profileRes.data.full_name}
      leaderboard={boardRes.data ?? []}
      myRank={rankRes.data}
      rewardsShowcase={showcaseRes.data ?? []}
      myRewards={myRewardsRes.data ?? []}
    />
  );
}

export default function LeaderboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 p-4">
          <Skeleton className="h-12 w-full" />
          <div className="grid grid-cols-3 gap-2">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <LeaderboardContent />
    </Suspense>
  );
}
