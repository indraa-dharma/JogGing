"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Html5Qrcode } from "html5-qrcode";
import { Check, Circle, LoaderCircle, QrCode, RotateCcw, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type DropBox = { box: string; loc: string; weight: number; km: number; vest: boolean; hotspot: boolean };
type Stage = "scan" | "verify" | "result";

const DEMO_QR = "https://jog-ging.vercel.app/simulasi-qr?box=JG-BOX-01&loc=Smart%20Drop-Box%20UII%20Terpadu&weight=500&km=2&vest=1&hotspot=0";

function parseDropBox(raw: string): DropBox | null {
  try {
    const url = new URL(raw, "https://jog-ging.vercel.app");
    if (url.origin !== "https://jog-ging.vercel.app" || url.pathname !== "/simulasi-qr") return null;
    const p = url.searchParams;
    const number = (key: string, fallback: number) => {
      const value = Number(p.get(key));
      return Number.isFinite(value) && value > 0 ? value : fallback;
    };
    return {
      box: p.get("box")?.trim() || "JG-BOX-01",
      loc: p.get("loc")?.trim() || "Smart Drop-Box UII Terpadu",
      weight: number("weight", 500),
      km: number("km", 2),
      vest: p.get("vest") !== "0",
      hotspot: p.get("hotspot") === "1",
    };
  } catch {
    return null;
  }
}

export function SimulationQRModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [stage, setStage] = useState<Stage>("scan");
  const [box, setBox] = useState<DropBox | null>(null);
  const [cameraError, setCameraError] = useState(false);
  const [notice, setNotice] = useState("");
  const [checks, setChecks] = useState(0);
  const [count, setCount] = useState(0);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const successRef = useRef(false);

  const stopScanner = useCallback(async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (scanner) {
      try { await scanner.stop(); } catch { /* Camera may already be stopped. */ }
      try { scanner.clear(); } catch { /* DOM may already be cleared. */ }
    }
  }, []);

  const begin = useCallback((value: DropBox) => {
    successRef.current = true;
    setBox(value);
    setStage("verify");
    setChecks(0);
    void stopScanner();
  }, [stopScanner]);

  const reset = () => {
    void stopScanner();
    successRef.current = false;
    setStage("scan"); setBox(null); setChecks(0); setCount(0); setCameraError(false); setNotice("");
  };

  useEffect(() => {
    if (!open || stage !== "scan") return;
    let cancelled = false;
    void import("html5-qrcode").then(async ({ Html5Qrcode }) => {
      if (cancelled) return;
      const scanner = new Html5Qrcode("jogging-simulation-qr-reader", { verbose: false });
      scannerRef.current = scanner;
      try {
        await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 240, height: 240 } }, (text) => {
          if (successRef.current) return;
          const parsed = parseDropBox(text);
          if (parsed) begin(parsed);
          else { setNotice("QR tidak dikenali sebagai Smart Drop-Box JogGing"); window.setTimeout(() => setNotice(""), 2600); }
        }, () => {});
      } catch { if (!cancelled) setCameraError(true); }
    }).catch(() => setCameraError(true));
    return () => { cancelled = true; void stopScanner(); };
  }, [open, stage, begin, stopScanner]);

  useEffect(() => {
    if (!open || stage !== "verify") return;
    const timers = [450, 900, 1350].map((ms, i) => window.setTimeout(() => setChecks(i + 1), ms));
    const done = window.setTimeout(() => setStage("result"), 1650);
    return () => { timers.forEach(clearTimeout); clearTimeout(done); };
  }, [open, stage]);

  const weightKg = (box?.weight ?? 500) / 1000;
  const eligibleKg = Math.min(weightKg, (box?.km ?? 2) * 0.5);
  const points = Math.round(eligibleKg * 500 * (box?.vest ? 1.1 : 1) * (box?.hotspot ? 1.5 : 1));
  const co2e = (weightKg * 1.5).toFixed(2);

  useEffect(() => {
    if (!open || stage !== "result") return;
    let frame = 0;
    const duration = 800;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      setCount(Math.round(points * progress));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [open, stage, points]);

  const close = (next: boolean) => { if (!next) reset(); onOpenChange(next); };

  return <Dialog open={open} onOpenChange={close}>
    <DialogContent className="[&>button]:hidden fixed inset-0 left-0 top-0 z-[70] flex h-[100dvh] w-full max-h-none max-w-none -translate-x-0 -translate-y-0 flex-col gap-0 overflow-y-auto rounded-none border-0 bg-[#f4fbf8] p-0 text-slate-900 shadow-none sm:rounded-none">
      <div className="flex min-h-14 items-center justify-between bg-emerald-950 px-5 text-white">
        <span className="text-xs font-bold tracking-wide">JOGGING <span className="text-emerald-300">/ DROP-BOX</span></span>
        <button type="button" onClick={() => close(false)} aria-label="Tutup simulasi" className="rounded-full p-2 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"><X size={18}/></button>
      </div>
      <div className="bg-emerald-100 px-4 py-2 text-center text-[11px] font-semibold tracking-wide text-emerald-950">MODE SIMULASI PROTOTIPE • Tidak mengubah poin asli / klasemen</div>
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pb-8 pt-6">
        <DialogTitle className="text-2xl font-black tracking-tight">{stage === "scan" ? "Pindai Drop-Box" : stage === "verify" ? "Memeriksa setoran" : "Setoran tervalidasi"}</DialogTitle>
        <DialogDescription className="mt-1 text-sm text-slate-600">{stage === "scan" ? "Arahkan kamera ke QR pada Smart IoT Drop-Box" : stage === "verify" ? "Pengecekan prototipe berlangsung sebentar." : "Botol PET masuk, dampakmu terhitung."}</DialogDescription>

        {stage === "scan" && <div className="flex flex-1 flex-col items-center justify-center py-6">
          <div className="relative w-full max-w-sm overflow-hidden rounded-3xl bg-slate-950 p-3 shadow-xl">
            <div id="jogging-simulation-qr-reader" className="min-h-[300px] overflow-hidden rounded-2xl [&_video]:h-[300px] [&_video]:w-full [&_video]:object-cover [&_img]:hidden [&_button]:hidden [&_select]:hidden [&_span]:hidden" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><div className="relative h-56 w-56 rounded-[2rem] border-2 border-emerald-300 shadow-[0_0_0_999px_rgba(2,20,16,0.28)]"><i className="absolute -left-0.5 -top-0.5 h-8 w-8 rounded-tl-2xl border-l-4 border-t-4 border-white"/><i className="absolute -right-0.5 -top-0.5 h-8 w-8 rounded-tr-2xl border-r-4 border-t-4 border-white"/><i className="absolute -bottom-0.5 -left-0.5 h-8 w-8 rounded-bl-2xl border-b-4 border-l-4 border-white"/><i className="absolute -bottom-0.5 -right-0.5 h-8 w-8 rounded-br-2xl border-b-4 border-r-4 border-white"/><span className="absolute left-3 right-3 top-1/2 h-px animate-pulse bg-emerald-300"/></div></div>
            {cameraError && <div className="absolute inset-3 grid place-items-center rounded-2xl bg-slate-900/90 px-8 text-center text-sm text-white">Kamera tidak tersedia. Gunakan simulasi scan di bawah.</div>}
          </div>
          {notice && <p role="status" className="mt-3 rounded-full bg-amber-100 px-4 py-2 text-xs font-semibold text-amber-900">{notice}</p>}
          <Button variant="ghost" size="sm" className="mt-5 text-xs text-slate-600" onClick={() => { const demo = parseDropBox(DEMO_QR); if (demo) begin(demo); }}>Kamera bermasalah? Simulasikan scan tanpa kamera</Button>
        </div>}

        {stage === "verify" && <div className="my-auto space-y-4 py-10">{["Geofence ≤ 50 m terverifikasi", "Klasifikasi TinyML: Botol PET valid", "Penimbangan Diferensial (ΔW) & TOTP 30 detik valid"].map((label, i) => <div key={label} className={`flex items-center gap-4 rounded-2xl border p-4 transition-all duration-300 ${checks > i ? "border-emerald-200 bg-white text-emerald-950" : "border-slate-200 bg-white/60 text-slate-400"}`}>{checks > i ? <Check className="h-5 w-5 text-emerald-600"/> : checks === i ? <LoaderCircle className="h-5 w-5 animate-spin text-teal-600"/> : <Circle className="h-5 w-5"/>}<span className="text-sm font-semibold">{label}</span></div>)}</div>}

        {stage === "result" && <div className="my-auto py-5">
          <div className="rounded-[2rem] bg-emerald-950 px-6 py-8 text-center text-white"><div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-emerald-400 text-emerald-950"><Check size={30} strokeWidth={3}/></div><p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-200">EcoPoints simulasi</p><p className="mt-1 text-5xl font-black tabular-nums">+{count}</p><p className="mt-1 text-sm text-emerald-100">poin bertambah secara visual</p></div>
          <div className="mt-4 divide-y divide-emerald-100 rounded-2xl border border-emerald-100 bg-white px-4 text-sm"><div className="flex justify-between gap-3 py-3"><span className="text-slate-500">Lokasi / ID Box</span><b className="text-right">{box?.loc} <span className="text-emerald-700">· {box?.box}</span></b></div><div className="flex justify-between py-3"><span className="text-slate-500">Berat PET / emisi</span><b>{box?.weight} g · {co2e} kg CO2e</b></div><div className="flex justify-between gap-3 py-3"><span className="text-slate-500">Bonus aktif</span><b className="text-right">{box?.vest && <span className="block">Rompi Aktif +10%</span>}{box?.hotspot && <span className="block">Hotspot 1,5x</span>}{!box?.vest && !box?.hotspot && "Tidak ada"}</b></div><div className="flex justify-between py-3"><span className="text-slate-500">Saldo contoh</span><b>1.250 → {new Intl.NumberFormat("id-ID").format(1250 + points)} poin</b></div></div>
          <p className="mt-4 flex items-center justify-center gap-2 text-center text-xs font-semibold text-emerald-800"><ShieldCheck size={15}/> Simulasi selesai — data tidak disimpan ke klasemen.</p>
          <div className="mt-6 grid grid-cols-2 gap-3"><Button variant="outline" onClick={reset}><RotateCcw size={16}/>Scan Ulang</Button><Button onClick={() => close(false)}>Tutup Simulasi</Button></div>
        </div>}
      </div>
    </DialogContent>
  </Dialog>;
}
