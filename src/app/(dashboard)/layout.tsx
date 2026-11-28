import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentProfile } from "@/actions/auth";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Skeleton } from "@/components/ui/skeleton";

async function DashboardShellLoader({ children }: { children: React.ReactNode }) {
  await connection();
  const profileRes = await getCurrentProfile();
  if (profileRes.error || !profileRes.data) {
    redirect("/login");
  }

  const profile = profileRes.data;
  const role =
    profile.role === "operator" || profile.role === "partner" || profile.role === "admin"
      ? profile.role
      : "operator";

  return (
    <DashboardShell role={role} fullName={profile.full_name} email={profile.email}>
      {children}
    </DashboardShell>
  );
}

function DashboardLayoutFallback() {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <div className="hidden w-64 shrink-0 border-r border-slate-200 bg-white p-5 lg:block">
        <Skeleton className="h-9 w-36" />
        <div className="mt-8 space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
      <div className="flex-1 p-8">
        <Skeleton className="h-8 w-64" />
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<DashboardLayoutFallback />}>
      <DashboardShellLoader>{children}</DashboardShellLoader>
    </Suspense>
  );
}
