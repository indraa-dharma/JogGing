"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  CalendarCheck,
  FileBarChart,
  LogOut,
  MapPin,
  Menu,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { logout } from "@/actions/auth";
import { JogGingLogo } from "@/components/shared/JogGingLogo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

interface DashboardShellProps {
  role: "operator" | "partner" | "admin";
  fullName: string;
  email: string;
  children: React.ReactNode;
}

const ROLE_CONFIG = {
  operator: {
    badge: "Komunitas / EO",
    badgeVariant: "violet" as const,
    basePath: "/operator",
    items: [
      { href: "/operator", label: "Ringkasan & Event", icon: CalendarCheck },
      { href: "/operator#absensi", label: "Absensi Peserta", icon: Users },
      { href: "/operator#lpj", label: "Ekspor LPJ PDF", icon: FileBarChart },
    ],
  },
  partner: {
    badge: "Mitra Bisnis & ESG",
    badgeVariant: "sky" as const,
    basePath: "/partner",
    items: [
      { href: "/partner", label: "Dampak ESG & PDF", icon: FileBarChart },
      { href: "/partner#titik-mitra", label: "Titik Drop-Off Mitra", icon: MapPin },
      { href: "/partner#voucher", label: "Voucher & Prize Pool", icon: Ticket },
    ],
  },
  admin: {
    badge: "Super Admin DIY",
    badgeVariant: "emeraldSolid" as const,
    basePath: "/admin",
    items: [
      { href: "/admin", label: "Heatmap & Liner IoT", icon: MapPin },
      { href: "/admin#audit-top15", label: "Audit Anti-Cheat Top 15", icon: ShieldAlert },
      { href: "/admin#kelola-pin", label: "Database Pin DIY", icon: Building2 },
      { href: "/admin#verifikasi-akun", label: "Verifikasi Akun", icon: ShieldCheck },
    ],
  },
};

export function DashboardShell({ role, fullName, email, children }: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const cfg = ROLE_CONFIG[role];

  const handleLogout = () => {
    startTransition(async () => {
      const res = await logout();
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success("Berhasil keluar dari akun.");
      router.push("/login");
      router.refresh();
    });
  };

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-200 px-5 py-5">
        <Link href={cfg.basePath} className="inline-flex">
          <JogGingLogo size="sm" showWordmark subtitle="Portal Institusional" />
        </Link>
        <div className="mt-3">
          <Badge variant={cfg.badgeVariant}>{cfg.badge}</Badge>
        </div>
      </div>

      <nav aria-label="Menu dashboard" className="flex-1 space-y-1 p-3">
        <p className="px-3 pb-1.5 pt-2 text-[11px] font-semibold text-slate-400">
          NAVIGASI UTAMA
        </p>
        {cfg.items.map((item) => {
          const Icon = item.icon;
          const isRoot = item.href === cfg.basePath;
          const active = isRoot && pathname === cfg.basePath;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                active
                  ? "bg-emerald-50 font-bold text-emerald-800"
                  : "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={active ? 2.2 : 1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <div className="mb-3 rounded-xl bg-slate-50 px-3 py-2.5">
          <p className="truncate text-sm font-bold text-slate-900">{fullName}</p>
          <p className="truncate text-xs text-slate-500">{email}</p>
        </div>
        <Button
          variant="outline"
          className="w-full justify-start text-red-600 hover:bg-red-50 hover:text-red-700"
          onClick={handleLogout}
          disabled={isPending}
        >
          <LogOut className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          {isPending ? "Keluar..." : "Keluar"}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:fixed lg:inset-y-0 lg:left-0 lg:block">
        {navContent}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
          <JogGingLogo size="sm" showWordmark />
          <Button
            variant="outline"
            size="icon"
            aria-label="Buka menu navigasi"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          </Button>
        </header>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Navigasi Dashboard JogGing</SheetTitle>
            </SheetHeader>
            {navContent}
          </SheetContent>
        </Sheet>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-5 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
