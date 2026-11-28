"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatNumberId, formatWibDate } from "@/lib/formatters";

export interface SharePosterData {
  pointsEarned: number;
  distanceKm: number;
  weightKg: number;
  co2ReducedKg: number;
  dropOffName: string;
  routeLatLngs: [number, number][];
  dateIso: string;
}

interface SharePosterModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: SharePosterData | null;
}

export function SharePosterModal({ open, onOpenChange, data }: SharePosterModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [posterUrl, setPosterUrl] = useState<string | null>(null);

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

      // Dark civic night-slate background with coastal accent strip
      const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
      grad.addColorStop(0, "#0F172A");
      grad.addColorStop(0.55, "#0B2938");
      grad.addColorStop(1, "#064E3B");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1920);

      // Top brand bar with official JogGing logo
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(72, 84, 96, 96, 22);
      ctx.fill();

      await new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          ctx.drawImage(img, 82, 94, 76, 76);
          resolve();
        };
        img.onerror = () => {
          ctx.fillStyle = "#10B981";
          ctx.font = "800 36px sans-serif";
          ctx.fillText("JG", 96, 146);
          resolve();
        };
        img.src = "/images/logo-jogging.png";
      });

      if (cancelled) return;

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 48px sans-serif";
      ctx.fillText("JogGing", 192, 134);
      ctx.fillStyle = "#94A3B8";
      ctx.font = "600 28px sans-serif";
      ctx.fillText("Jogja Plogging • Daerah Istimewa Yogyakarta", 192, 174);

      // Date & location
      ctx.fillStyle = "#34D399";
      ctx.font = "700 30px sans-serif";
      ctx.fillText(`${formatWibDate(data.dateIso)}  •  ${data.dropOffName}`, 72, 268);

      // Route canvas box
      ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(72, 320, 936, 760, 40);
      ctx.fill();
      ctx.stroke();

      // Draw normalized GPS route polyline
      const pts =
        data.routeLatLngs.length >= 2
          ? data.routeLatLngs
          : [
              [-7.7956, 110.3695],
              [-7.792, 110.371],
              [-7.788, 110.367],
              [-7.783, 110.370],
            ];
      const lats = pts.map((p) => p[0]);
      const lngs = pts.map((p) => p[1]);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      const spanLat = Math.max(maxLat - minLat, 0.001);
      const spanLng = Math.max(maxLng - minLng, 0.001);

      const mapBox = { x: 152, y: 400, w: 776, h: 600 };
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

      // Main EcoPoints highlight
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 132px sans-serif";
      ctx.fillText(`+${formatNumberId(data.pointsEarned)}`, 72, 1260);
      ctx.fillStyle = "#34D399";
      ctx.font = "700 42px sans-serif";
      ctx.fillText("ECOPOINTS TERVERIFIKASI", 72, 1320);

      // 3 Impact Metrics Row
      const metrics = [
        { label: "JARAK LARI", value: `${formatNumberId(data.distanceKm, 2)} km` },
        { label: "SAMPAH DISETOR", value: `${formatNumberId(data.weightKg, 2)} kg` },
        { label: "REDUKSI CO2e", value: `${formatNumberId(data.co2ReducedKg, 2)} kg` },
      ];

      metrics.forEach((m, idx) => {
        const x = 72 + idx * 320;
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        ctx.beginPath();
        ctx.roundRect(x, 1410, 296, 220, 28);
        ctx.fill();

        ctx.fillStyle = "#94A3B8";
        ctx.font = "700 24px sans-serif";
        ctx.fillText(m.label, x + 28, 1480);

        ctx.fillStyle = "#FFFFFF";
        ctx.font = "800 46px sans-serif";
        ctx.fillText(m.value, x + 28, 1560);
      });

      // Footer
      ctx.fillStyle = "#CBD5E1";
      ctx.font = "600 28px sans-serif";
      ctx.fillText("#JogGingDIY  •  Lari Sehat, Jogja Bersih", 72, 1780);

      if (!cancelled) {
        setPosterUrl(canvas.toDataURL("image/png"));
      }
    };

    void drawPoster();
    return () => {
      cancelled = true;
    };
  }, [open, data]);

  const handleDownload = () => {
    if (!posterUrl) return;
    const link = document.createElement("a");
    link.href = posterUrl;
    link.download = `jogging-poster-${Date.now()}.png`;
    link.click();
    toast.success("Poster 1080×1920 berhasil diunduh.");
  };

  const handleShare = async () => {
    if (!canvasRef.current || !data) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvasRef.current?.toBlob(resolve, "image/png"),
      );
      if (blob && navigator.share) {
        const file = new File([blob], "jogging-session.png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: "Sesi Plogging JogGing DIY",
            text: `Baru saja setor ${data.weightKg} kg sampah & kurangi ${data.co2ReducedKg} kg CO2e lewat JogGing!`,
            files: [file],
          });
          return;
        }
      }
      handleDownload();
    } catch {
      handleDownload();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-slate-900 border-slate-800 text-white max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-white">Setoran Terverifikasi</DialogTitle>
          <DialogDescription className="text-slate-300">
            Bagikan pencapaian plogging Anda ke Instagram Story atau WhatsApp.
          </DialogDescription>
        </DialogHeader>

        <canvas ref={canvasRef} className="hidden" />

        {posterUrl && (
          <div className="mx-auto w-full max-w-[240px] overflow-hidden rounded-2xl border border-slate-700 bg-slate-950">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl}
              alt="Pratinjau Poster Sesi Plogging JogGing"
              width={240}
              height={426}
              className="aspect-[9/16] w-full object-cover"
            />
          </div>
        )}

        <div className="flex flex-col gap-2">
          <Button size="lg" className="w-full" onClick={() => void handleShare()}>
            <Share2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Bagikan ke IG Story / WA</span>
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="w-full border-slate-700 bg-slate-800 text-white hover:bg-slate-700 hover:text-white"
            onClick={handleDownload}
          >
            <Download className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Unduh Poster (PNG)</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
