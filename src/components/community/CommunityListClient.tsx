"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, MapPin, Plus, Users } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatWibDateTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { Database } from "@/types/database.types";

type EventRow = Database["public"]["Tables"]["events"]["Row"];

const TYPE_FILTERS: Array<{ label: string; value: "all" | "official_event" | "open_trip" }> = [
  { label: "Semua", value: "all" },
  { label: "Official Event", value: "official_event" },
  { label: "Open Trip", value: "open_trip" },
];

export function CommunityListClient({ events }: { events: EventRow[] }) {
  const [filter, setFilter] = useState<"all" | "official_event" | "open_trip">("all");

  const filtered = useMemo(() => {
    if (filter === "all") return events;
    return events.filter((e) => e.event_type === filter);
  }, [events, filter]);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 space-y-3 border-b border-slate-200 bg-white px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">Komunitas &amp; Event</h1>
            <p className="text-xs text-slate-500">Agenda plogging bersama di DIY</p>
          </div>
          <Button asChild size="sm">
            <Link href="/community/create">
              <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              <span>Buat Open Trip</span>
            </Link>
          </Button>
        </div>

        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Filter tipe acara">
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={cn(
                "h-9 rounded-xl border text-xs font-bold transition-colors",
                filter === f.value
                  ? "border-emerald-500 bg-emerald-500 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>

      <main className="space-y-3 p-4">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Belum ada acara untuk filter ini"
            description="Ajak teman lari di sekitarmu dengan membuat Open Trip plogging mandiri."
            actionLabel="Buat Open Trip"
            actionHref="/community/create"
          />
        ) : (
          filtered.map((ev) => {
            const isOfficial = ev.event_type === "official_event";
            return (
              <Card key={ev.id}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={isOfficial ? "violet" : "sky"}>
                      {isOfficial ? "Official Event" : "Open Trip"}
                    </Badge>
                    <span className="text-xs font-medium text-slate-500">{ev.district_area}</span>
                  </div>

                  <h2 className="mt-2 text-base font-bold text-slate-900">{ev.title}</h2>

                  {ev.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">{ev.description}</p>
                  )}

                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>{formatWibDateTime(ev.start_time)}</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span className="truncate">{ev.meeting_point}</span>
                    </p>
                  </div>

                  <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 tabular-nums">
                      <Users className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      Kuota {ev.max_quota} peserta
                    </span>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/community/${ev.id}`}>Lihat Detail</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </main>
    </div>
  );
}
