"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, MapPin, Play, Trophy, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const LEFT_NAV = [
  { href: "/home", label: "Beranda", icon: Home },
  { href: "/map", label: "Peta", icon: MapPin },
];

const RIGHT_NAV = [
  { href: "/leaderboard", label: "Klasemen", icon: Trophy },
  { href: "/community", label: "Komunitas", icon: Users },
];

export function PloggerBottomNav() {
  const pathname = usePathname();

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const trackerActive = isActive("/tracker");

  return (
    <nav
      aria-label="Navigasi utama pelari"
      className="fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 border-t border-slate-200 bg-white"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="grid h-16 grid-cols-5 items-center px-1">
        {LEFT_NAV.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] transition-colors",
                active ? "font-bold text-emerald-600" : "font-medium text-slate-500 hover:text-slate-900",
              )}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-8 rounded-b-full bg-emerald-500"
                />
              )}
              <Icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <div className="flex flex-col items-center justify-center">
          <Link
            href="/tracker"
            aria-label="Mulai sesi plogging"
            aria-current={trackerActive ? "page" : undefined}
            className={cn(
              "-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg ring-4 ring-white transition-colors hover:bg-emerald-600 active:bg-emerald-700",
              trackerActive && "bg-emerald-600 ring-emerald-50",
            )}
          >
            <Play className="ml-0.5 h-6 w-6 fill-current" strokeWidth={2} aria-hidden="true" />
          </Link>
          <span
            className={cn(
              "mt-0.5 text-[11px]",
              trackerActive ? "font-bold text-emerald-600" : "font-semibold text-slate-700",
            )}
          >
            Mulai
          </span>
        </div>

        {RIGHT_NAV.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] transition-colors",
                active ? "font-bold text-emerald-600" : "font-medium text-slate-500 hover:text-slate-900",
              )}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-8 rounded-b-full bg-emerald-500"
                />
              )}
              <Icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
