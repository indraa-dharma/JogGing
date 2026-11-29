"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Flame,
  Home,
  MessageCircle,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatNumberId, formatWibDate } from "@/lib/formatters";

export interface SharePosterData {
  pointsEarned: number;
  distanceKm: number;
  weightKg: number;
  co2ReducedKg: number;
  dropOffName: string;
  routeLatLngs: [number, number][];
  dateIso: string;
  hasVest?: boolean;
  passedHotspot?: boolean;
}

interface SharePosterModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: SharePosterData | null;
}

export function SharePosterModal({ open, onOpenChange, data }: SharePosterModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  const summaryText = useMemo(() => {
    if (!data) return "";
    const bonuses: string[] = [];
    if (data.hasVest) bonuses.push("Vest +10%");
    if (data.passedHotspot) bonuses.push("Hotspot 1,5x");

    const lines = [
      `Rekap Sesi Plogging JogGing DIY (${formatWibDate(data.dateIso)})`,
      `Titik Setor: ${data.dropOffName}`,
      `Jarak Lari: ${formatNumberId(data.distanceKm, 2)} km`,
      `Sampah Disetor: ${formatNumberId(data.weightKg, 2)} kg`,
      `Reduksi Karbon: ${formatNumberId(data.co2ReducedKg, 2)} kg CO2e`,
      `EcoPoints Didapat: +${formatNumberId(data.pointsEarned)} poin`,
    ];
    if (bonuses.length > 0) {
      lines.push(`Bonus Aktif: ${bonuses.join(", ")}`);
    }
    lines.push("Lari Sehat, Jogja Bersih. #JogGingDIY");
    return lines.join("\n");
  }, [data]);

  useEffect(() => {
    if (!open || !data) return;

    let cancelled = false;
    const drawPoster = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Jeju Coastal Fresh light canvas background
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, 1080, 1920);

      // Top coastal gradient header (#10B981 -> #0EA5E9)
      const headerGrad = ctx.createLinearGradient(0, 0, 1080, 460);
      headerGrad.addColorStop(0, "#059669");
      headerGrad.addColorStop(0.55, "#10B981");
      headerGrad.addColorStop(1, "#0EA5E9");
      ctx.fillStyle = headerGrad;
      ctx.beginPath();
      ctx.roundRect(0, 0, 1080, 440, [0, 0, 56, 56]);
      ctx.fill();

      // Official JogGing logo badge
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(72, 78, 100, 100, 24);
      ctx.fill();

      await new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          ctx.drawImage(img, 84, 90, 76, 76);
          resolve();
        };
        img.onerror = () => {
          ctx.fillStyle = "#059669";
          ctx.font = "800 38px sans-serif";
          ctx.fillText("JG", 96, 144);
          resolve();
        };
        img.src = "/images/logo-jogging.png";
      });

      if (cancelled) return;

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 52px sans-serif";
      ctx.fillText("JogGing", 196, 128);
      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      ctx.font = "600 28px sans-serif";
      ctx.fillText("Jogja Plogging • Daerah Istimewa Yogyakarta", 196, 170);

      // Date & drop-off location pill
      ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
      ctx.beginPath();
      ctx.roundRect(72, 224, 936, 78, 22);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 28px sans-serif";
      const locText = `${formatWibDate(data.dateIso)}  •  ${data.dropOffName}`;
      ctx.fillText(locText.slice(0, 54), 102, 273);

      // Active bonus pills on header (Vest +10% / Hotspot 1,5x)
      let pillX = 72;
      if (data.hasVest) {
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.roundRect(pillX, 328, 256, 56, 18);
        ctx.fill();
        ctx.fillStyle = "#065F46";
        ctx.font = "800 26px sans-serif";
        ctx.fillText("VEST AKTIF +10%", pillX + 24, 365);
        pillX += 276;
      }
      if (data.passedHotspot) {
        ctx.fillStyle = "#FEF2F2";
        ctx.beginPath();
        ctx.roundRect(pillX, 328, 268, 56, 18);
        ctx.fill();
        ctx.fillStyle = "#B91C1C";
        ctx.font = "800 26px sans-serif";
        ctx.fillText("HOTSPOT 1,5x", pillX + 36, 365);
      }

      // Route card container
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(72, 488, 936, 670, 36);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#64748B";
      ctx.font = "700 24px sans-serif";
      ctx.fillText("JEJAK RUTE PLOGGING GPS", 116, 546);

      // Draw normalized GPS route polyline
      const pts =
        data.routeLatLngs.length >= 2
          ? data.routeLatLngs
          : [
              [-7.7956, 110.3695],
              [-7.792, 110.371],
              [-7.788, 110.367],
              [-7.783, 110.37],
            ];
      const lats = pts.map((p) => p[0]);
      const lngs = pts.map((p) => p[1]);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      const spanLat = Math.max(maxLat - minLat, 0.001);
      const spanLng = Math.max(maxLng - minLng, 0.001);

      const mapBox = { x: 152, y: 600, w: 776, h: 486 };
      const project = (lat: number, lng: number): [number, number] => [
        mapBox.x + ((lng - minLng) / spanLng) * mapBox.w,
        mapBox.y + mapBox.h - ((lat - minLat) / spanLat) * mapBox.h,
      ];

      ctx.strokeStyle = "#10B981";
      ctx.lineWidth = 14;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      pts.forEach(([lat, lng], i) => {
        const [px, py] = project(lat, lng);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      const [sx, sy] = project(pts[0][0], pts[0][1]);
      const [ex, ey] = project(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      ctx.fillStyle = "#0EA5E9";
      ctx.beginPath();
      ctx.arc(sx, sy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#10B981";
      ctx.beginPath();
      ctx.arc(ex, ey, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 6;
      ctx.stroke();

      // EcoPoints highlight card
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#10B981";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(72, 1200, 936, 210, 32);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#64748B";
      ctx.font = "700 26px sans-serif";
      ctx.fillText("ECOPOINTS TERVERIFIKASI", 116, 1262);
      ctx.fillStyle = "#059669";
      ctx.font = "800 96px sans-serif";
      ctx.fillText(`+${formatNumberId(data.pointsEarned)} poin`, 116, 1368);

      // 3 Impact Metrics Cards
      const metrics = [
        { label: "JARAK LARI", value: `${formatNumberId(data.distanceKm, 2)} km`, accent: "#0EA5E9" },
        { label: "SAMPAH", value: `${formatNumberId(data.weightKg, 2)} kg`, accent: "#10B981" },
        { label: "REDUKSI CO2e", value: `${formatNumberId(data.co2ReducedKg, 2)} kg`, accent: "#0D9488" },
      ];

      metrics.forEach((m, idx) => {
        const x = 72 + idx * 320;
        ctx.fillStyle = "#FFFFFF";
        ctx.strokeStyle = "#E2E8F0";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(x, 1450, 296, 220, 28);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#64748B";
        ctx.font = "700 24px sans-serif";
        ctx.fillText(m.label, x + 28, 1516);

        ctx.fillStyle = m.accent;
        ctx.font = "800 46px sans-serif";
        ctx.fillText(m.value, x + 28, 1602);
      });

      // Civic footer
      ctx.fillStyle = "#475569";
      ctx.font = "700 28px sans-serif";
      ctx.fillText("#JogGingDIY  •  Lari Sehat, Jogja Bersih", 72, 1806);

      if (!cancelled) {
        setPosterUrl(canvas.toDataURL("image/png"));
      }
    };

    void drawPoster();
    return () => {
      cancelled = true;
    };
  }, [open, data]);

  const handleDownloadPoster = () => {
    if (!posterUrl) return;
    const link = document.createElement("a");
    link.href = posterUrl;
    link.download = `jogging-activity-${Date.now()}.png`;
    link.click();
    toast.success("Poster 1080×1920 berhasil diunduh.");
  };

  const handleSharePoster = async () => {
    if (!canvasRef.current || !data) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvasRef.current?.toBlob(resolve, "image/png"),
      );
      if (blob && navigator.share) {
        const file = new File([blob], "jogging-activity.png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: "Aktivitas Plogging JogGing DIY",
            text: summaryText,
            files: [file],
          });
          return;
        }
      }
      handleDownloadPoster();
    } catch {
      handleDownloadPoster();
    }
  };

  const handleCopyText = async () => {
    if (!summaryText) return;
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedText(true);
      toast.success("Ringkasan teks disalin ke clipboard.");
      window.setTimeout(() => setCopiedText(false), 2000);
    } catch {
      toast.error("Gagal menyalin teks.");
    }
  };

  const handleShareText = async () => {
    if (!summaryText) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "Rekap Sesi Plogging JogGing",
          text: summaryText,
        });
        return;
      } catch {
        // user dismissed or unsupported; fall through to WhatsApp link
      }
    }
    window.open(
      `https://wa.me/?text=${encodeURIComponent(summaryText)}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" strokeWidth={2.2} aria-hidden="true" />
            <DialogTitle>Sesi Selesai &amp; Poin Diklaim</DialogTitle>
          </div>
          <DialogDescription>
            Bagikan hasil lari bersih Anda dalam bentuk poster 1080×1920 atau ringkasan teks.
          </DialogDescription>
        </DialogHeader>

        <canvas ref={canvasRef} className="hidden" />

        {data && (
          <div className="space-y-4">
            {/* Minimal single-strip session summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs tabular-nums">
              <span className="text-base font-extrabold text-emerald-600">
                +{formatNumberId(data.pointsEarned)} poin
              </span>
              <span className="text-slate-600">
                {formatNumberId(data.distanceKm, 2)} km • {formatNumberId(data.weightKg, 2)} kg •{" "}
                {formatNumberId(data.co2ReducedKg, 2)} kg CO2e
              </span>
              {(data.hasVest || data.passedHotspot) && (
                <div className="flex w-full flex-wrap gap-1.5 pt-1">
                  {data.hasVest && (
                    <Badge variant="default">
                      <ShieldCheck className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                      Vest +10%
                    </Badge>
                  )}
                  {data.passedHotspot && (
                    <Badge variant="red">
                      <Flame className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                      Hotspot 1,5x
                    </Badge>
                  )}
                </div>
              )}
            </div>

            <Tabs defaultValue="poster">
              <TabsList>
                <TabsTrigger value="poster">Poster Visual</TabsTrigger>
                <TabsTrigger value="text">Ringkasan Teks</TabsTrigger>
              </TabsList>

              <TabsContent value="poster" className="space-y-3">
                {posterUrl && (
                  <div className="mx-auto w-full max-w-[210px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={posterUrl}
                      alt="Pratinjau poster sesi plogging JogGing 1080x1920"
                      width={210}
                      height={373}
                      className="aspect-[9/16] w-full object-cover"
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Button size="lg" onClick={() => void handleSharePoster()}>
                    <Share2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    <span>Bagikan</span>
                  </Button>
                  <Button variant="outline" size="lg" onClick={handleDownloadPoster}>
                    <Download className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    <span>Unduh PNG</span>
                  </Button>
                </div>
              </TabsContent>

              <TabsContent value="text" className="space-y-3">
                <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-sans text-xs leading-relaxed text-slate-800">
                  {summaryText}
                </pre>
                <div className="grid grid-cols-2 gap-2">
                  <Button size="lg" onClick={() => void handleShareText()}>
                    <MessageCircle className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    <span>Bagikan WA</span>
                  </Button>
                  <Button variant="outline" size="lg" onClick={() => void handleCopyText()}>
                    {copiedText ? (
                      <Check className="h-4 w-4 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    )}
                    <span>{copiedText ? "Tersalin" : "Salin Teks"}</span>
                  </Button>
                </div>
              </TabsContent>
            </Tabs>

            <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
                Selesai
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link href="/home">
                  <Home className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  <span>Ke Beranda</span>
                </Link>
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
