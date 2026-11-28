"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Flag,
  Loader2,
  MapPin,
  MessageSquare,
  Send,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  cancelEventJoin,
  deleteOpenTrip,
  getEventMessages,
  joinEvent,
  sendEventMessage,
} from "@/actions/community";
import type { MapDropOffPin } from "@/actions/map";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatWibDateTime, getInitials } from "@/lib/formatters";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database.types";

const EventMiniMap = dynamic(() => import("@/components/map/EventMiniMap"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

type EventRow = Database["public"]["Tables"]["events"]["Row"];
type MessageRow = Database["public"]["Tables"]["event_messages"]["Row"] & {
  sender_name: string;
  sender_avatar_url: string | null;
};

interface ParticipantItem {
  id: string;
  user_id: string;
  status: string;
  joined_at: string;
  full_name: string;
  avatar_url: string | null;
  has_vest: boolean;
}

interface EventDetailClientProps {
  currentUserId: string;
  currentUserName: string;
  event: EventRow;
  finishPin: MapDropOffPin | null;
  initialParticipants: ParticipantItem[];
  initialMessages: MessageRow[];
}

export function EventDetailClient({
  currentUserId,
  currentUserName,
  event,
  finishPin,
  initialParticipants,
  initialMessages,
}: EventDetailClientProps) {
  const router = useRouter();
  const [participants, setParticipants] = useState<ParticipantItem[]>(initialParticipants);
  const [messages, setMessages] = useState<MessageRow[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isJoining, startJoinTransition] = useTransition();
  const [isSending, startSendTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const isJoined = participants.some((p) => p.user_id === currentUserId);
  const isOfficial = event.event_type === "official_event";
  const canDeleteOpenTrip = !isOfficial && event.creator_id === currentUserId;

  // Supabase Realtime subscription for event coordination chat
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`event-chat-${event.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "event_messages",
          filter: `event_id=eq.${event.id}`,
        },
        async () => {
          const refreshed = await getEventMessages(event.id, 100);
          if (refreshed.data) {
            setMessages(refreshed.data);
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [event.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleToggleJoin = () => {
    startJoinTransition(async () => {
      if (isJoined) {
        const res = await cancelEventJoin(event.id);
        if (res.error) {
          toast.error(res.error);
          return;
        }
        setParticipants((prev) => prev.filter((p) => p.user_id !== currentUserId));
        toast.info("Keikutsertaan Anda dibatalkan.");
      } else {
        const res = await joinEvent(event.id);
        if (res.error) {
          toast.error(res.error);
          return;
        }
        setParticipants((prev) => [
          ...prev,
          {
            id: `local-${currentUserId}`,
            user_id: currentUserId,
            status: "joined",
            joined_at: new Date().toISOString(),
            full_name: currentUserName,
            avatar_url: null,
            has_vest: false,
          },
        ]);
        toast.success("Anda resmi terdaftar pada acara ini.");
      }
    });
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    startSendTransition(async () => {
      const res = await sendEventMessage({ eventId: event.id, message: clean });
      if (res.error || !res.data) {
        toast.error(res.error ?? "Gagal mengirim pesan.");
        return;
      }
      setDraft("");
      setMessages((prev) => {
        if (prev.some((m) => m.id === res.data!.id)) return prev;
        return [
          ...prev,
          {
            ...res.data!,
            sender_name: currentUserName,
            sender_avatar_url: null,
          },
        ];
      });
    });
  };

  const handleDeleteOpenTrip = () => {
    startDeleteTransition(async () => {
      const res = await deleteOpenTrip(event.id);
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success("Open Trip berhasil dihapus.");
      setDeleteOpen(false);
      router.push("/community");
      router.refresh();
    });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-3.5">
        <Button asChild variant="ghost" size="icon-sm" aria-label="Kembali ke daftar acara">
          <Link href="/community">
            <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-extrabold text-slate-900">{event.title}</h1>
          <p className="text-xs text-slate-500">{event.district_area}</p>
        </div>
        <Badge variant={isOfficial ? "violet" : "sky"}>
          {isOfficial ? "Official" : "Open Trip"}
        </Badge>
      </header>

      <main className="space-y-4 p-4">
        {/* Mini Map */}
        <div className="h-44 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <EventMiniMap finishPin={finishPin} meetingPointLabel={event.meeting_point} />
        </div>

        {/* Event Details */}
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="space-y-2 text-xs text-slate-700">
              <p className="flex items-start gap-2">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                <span>
                  <strong>Jadwal:</strong> {formatWibDateTime(event.start_time)} s/d{" "}
                  {formatWibDateTime(event.end_time)}
                </span>
              </p>
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" strokeWidth={2} aria-hidden="true" />
                <span>
                  <strong>Titik Kumpul:</strong> {event.meeting_point}
                </span>
              </p>
              {finishPin && (
                <p className="flex items-start gap-2">
                  <Flag className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" strokeWidth={2} aria-hidden="true" />
                  <span>
                    <strong>Pos Finis Drop-Off:</strong> {finishPin.name}
                  </span>
                </p>
              )}
              <p className="flex items-center gap-2 tabular-nums">
                <Users className="h-4 w-4 shrink-0 text-slate-500" strokeWidth={2} aria-hidden="true" />
                <span>
                  <strong>Peserta:</strong> {participants.length} / {event.max_quota} orang
                </span>
              </p>
            </div>

            {event.description && (
              <p className="border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-600">
                {event.description}
              </p>
            )}

            <Button
              size="lg"
              variant={isJoined ? "outline" : "default"}
              className="w-full"
              disabled={isJoining || (!isJoined && participants.length >= event.max_quota)}
              onClick={handleToggleJoin}
            >
              {isJoining && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {isJoined
                  ? "Batal Ikut Acara"
                  : participants.length >= event.max_quota
                    ? "Kuota Penuh"
                    : "Gabung Acara"}
              </span>
            </Button>

            {canDeleteOpenTrip && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>Hapus Open Trip</span>
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Participants List */}
        <Card>
          <CardContent className="p-4">
            <h2 className="text-sm font-bold text-slate-900">
              Peserta Terdaftar ({participants.length})
            </h2>
            {participants.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                Belum ada peserta terdaftar. Jadilah yang pertama bergabung.
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {participants.map((p) => (
                  <div
                    key={p.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1 pr-2.5 text-xs font-semibold text-slate-700"
                  >
                    <Avatar className="h-6 w-6">
                      {p.avatar_url && <AvatarImage src={p.avatar_url} alt={p.full_name} />}
                      <AvatarFallback className="text-[10px]">
                        {getInitials(p.full_name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="max-w-[120px] truncate">{p.full_name}</span>
                    {p.has_vest && (
                      <ShieldCheck className="h-3 w-3 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Live Chat Coordination */}
        <Card>
          <CardContent className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <MessageSquare className="h-4 w-4 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                Live Chat Koordinasi
              </h2>
              <span className="text-[11px] font-medium text-emerald-700">Realtime</span>
            </div>

            <div className="max-h-64 space-y-2.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
              {messages.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Belum ada pesan. Mulai koordinasi titik kumpul atau perlengkapan di sini.
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.user_id === currentUserId;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
                    >
                      <span className="mb-0.5 text-[10px] font-semibold text-slate-500">
                        {mine ? "Anda" : m.sender_name}
                      </span>
                      <div
                        className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                          mine
                            ? "bg-emerald-500 text-white"
                            : "border border-slate-200 bg-white text-slate-800"
                        }`}
                      >
                        {m.message}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleSendMessage} className="mt-3 flex gap-2">
              <Input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Tulis pesan koordinasi..."
                aria-label="Tulis pesan koordinasi"
                maxLength={500}
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Kirim pesan"
                disabled={isSending || draft.trim().length === 0}
              >
                {isSending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Open Trip?</DialogTitle>
            <DialogDescription>
              Acara &ldquo;{event.title}&rdquo; beserta daftar peserta dan chat koordinasinya akan dihapus permanen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteOpen(false)} disabled={isDeleting}>
              Batal
            </Button>
            <Button type="button" variant="destructive" onClick={handleDeleteOpenTrip} disabled={isDeleting}>
              {isDeleting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>Ya, Hapus</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
