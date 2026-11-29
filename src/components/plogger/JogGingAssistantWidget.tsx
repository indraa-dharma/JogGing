"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Loader2, Minus, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS = [
  "Rekap aktivitasku",
  "Titik setor buka terdekat",
  "Info Hotspot 1,5x",
  "Aturan EcoPoints & hadiah",
];

function renderFormattedLines(text: string) {
  return text.split("\n").map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <p key={lineIdx} className={lineIdx > 0 ? "mt-1" : undefined}>
        {parts.map((part, idx) =>
          part.startsWith("**") && part.endsWith("**") ? (
            <strong key={idx} className="font-bold text-slate-900">
              {part.slice(2, -2)}
            </strong>
          ) : (
            <span key={idx}>{part}</span>
          ),
        )}
      </p>
    );
  });
}

export function JogGingAssistantWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Halo! Saya Asisten JogGing. Tanyakan rekap aktivitasmu, rekomendasi titik drop-off DIY yang sedang buka, hotspot 1,5x, atau aturan EcoPoints.",
    },
  ]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [open, messages.length, sending]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // Grab location silently once chat is opened so drop-off recommendations include distance
  useEffect(() => {
    if (!open || coords || typeof navigator === "undefined" || !("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {
        // optional GPS; assistant works without coordinates
      },
      { maximumAge: 60000, timeout: 4000 },
    );
  }, [open, coords]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: clean,
    };
    const historyPayload = messages
      .filter((m) => m.id !== "welcome")
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setDraft("");
    setSending(true);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: clean,
          history: historyPayload,
          userLat: coords?.lat,
          userLng: coords?.lng,
        }),
      });
      const json = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !json.reply) {
        toast.error(json.error ?? "Asisten sedang sibuk. Coba beberapa saat lagi.");
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: json.reply!,
        },
      ]);
    } catch {
      toast.error("Tidak dapat terhubung ke Asisten JogGing.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="pointer-events-none fixed bottom-20 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 px-4">
      {open && (
        <section
          aria-label="Jendela chat Asisten JogGing"
          className="pointer-events-auto mb-3 flex h-[410px] max-h-[64vh] w-full max-w-[356px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg"
        >
          {/* Minimalist Jeju Coastal Header */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Bot className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-extrabold leading-tight text-slate-900">
                  Asisten JogGing
                </p>
                <p className="text-[10px] text-slate-500">Rekap aktivitas &amp; titik DIY</p>
              </div>
            </div>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Minimalkan chat asisten"
                onClick={() => setOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <Minus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Tutup chat asisten"
                onClick={() => setOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-2.5 overflow-y-auto bg-slate-50/70 p-3 text-xs">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn("flex", msg.role === "user" ? "justify-end" : "justify-start")}
              >
                <div
                  className={cn(
                    "max-w-[86%] rounded-2xl px-3 py-2 leading-relaxed",
                    msg.role === "user"
                      ? "bg-emerald-500 text-white"
                      : "border border-slate-200/80 bg-white text-slate-700",
                  )}
                >
                  {msg.role === "assistant" ? renderFormattedLines(msg.content) : msg.content}
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white px-3 py-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" aria-hidden="true" />
                  <span>Menyiapkan jawaban...</span>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Quick Prompt Chips */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 bg-white px-3 py-2">
            {QUICK_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(chip)}
                className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(draft);
            }}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5"
          >
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Tanya rekap atau titik setor..."
              aria-label="Ketik pertanyaan untuk Asisten JogGing"
              maxLength={600}
              disabled={sending}
              className="h-10 text-xs"
            />
            <Button
              type="submit"
              size="icon"
              aria-label="Kirim pertanyaan"
              disabled={sending || draft.trim().length === 0}
              className="h-10 w-10 shrink-0"
            >
              <Send className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </Button>
          </form>
        </section>
      )}

      {/* Floating Circular Bot Trigger — crisp white/emerald so it never competes with the center Mulai FAB */}
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? "Tutup Asisten JogGing" : "Buka Asisten AI JogGing"}
        onClick={() => setOpen((prev) => !prev)}
        className="pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-200 bg-white text-emerald-600 shadow-md transition-colors hover:border-emerald-400 hover:bg-emerald-50 active:bg-emerald-100"
      >
        {open ? (
          <X className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        ) : (
          <Bot className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
