import { Suspense } from "react";
import { PloggerBottomNav } from "@/components/layout/PloggerBottomNav";

export default function PloggerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-100">
      <div className="relative mx-auto min-h-screen w-full max-w-[480px] border-x border-slate-200 bg-white pb-24">
        {children}
        <Suspense fallback={<div className="h-16" />}>
          <PloggerBottomNav />
        </Suspense>
      </div>
    </div>
  );
}
