"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatWibDateTime } from "@/lib/formatters";

interface LiveCameraWatermarkProps {
  locationName: string;
  latitude: number | null;
  longitude: number | null;
  onCapture: (file: File, previewUrl: string) => void;
  capturedPreviewUrl: string | null;
  onRetake: () => void;
}

export function LiveCameraWatermark({
  locationName,
  latitude,
  longitude,
  onCapture,
  capturedPreviewUrl,
  onRetake,
}: LiveCameraWatermarkProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    stopCamera();

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Browser Anda tidak mendukung akses kamera langsung.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setReady(true);
      }
    } catch {
      setCameraError(
        "Akses kamera belakang ditolak atau tidak tersedia. Aktifkan izin kamera pada browser Anda.",
      );
    }
  }, [stopCamera]);

  useEffect(() => {
    if (!capturedPreviewUrl) {
      void startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [capturedPreviewUrl, startCamera, stopCamera]);

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || !ready) return;

    const maxW = 960;
    const rawW = video.videoWidth || 960;
    const rawH = video.videoHeight || 720;
    const scale = rawW > maxW ? maxW / rawW : 1;
    const width = Math.round(rawW * scale);
    const height = Math.round(rawH * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);

    // Permanent anti-fraud watermark bar
    const barHeight = Math.max(88, Math.round(height * 0.16));
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.fillRect(0, height - barHeight, width, barHeight);

    ctx.fillStyle = "#10B981";
    ctx.fillRect(0, height - barHeight, width, 4);

    const padX = 18;
    const baseY = height - barHeight + 28;
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 18px sans-serif";
    ctx.fillText(`JogGing Live Proof • ${locationName}`, padX, baseY);

    ctx.fillStyle = "#CBD5E1";
    ctx.font = "500 14px sans-serif";
    const coordStr =
      latitude !== null && longitude !== null
        ? `GPS: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
        : "GPS: Terverifikasi Geofence 50m";
    ctx.fillText(`${coordStr}  |  ${formatWibDateTime(new Date())}`, padX, baseY + 26);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.75),
    );
    if (!blob) return;

    const file = new File([blob], `jogging-proof-${Date.now()}.jpg`, {
      type: "image/jpeg",
    });
    const previewUrl = canvas.toDataURL("image/jpeg", 0.75);
    stopCamera();
    onCapture(file, previewUrl);
  };

  if (capturedPreviewUrl) {
    return (
      <div className="space-y-2.5">
        <div className="relative overflow-hidden rounded-xl border border-emerald-200 bg-slate-900">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={capturedPreviewUrl}
            alt="Foto bukti setor sampah dengan watermark GPS"
            width={640}
            height={480}
            className="aspect-[4/3] w-full object-cover"
          />
          <div className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white">
            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            Watermark Terpasang
          </div>
        </div>
        <Button variant="outline" size="sm" className="w-full" onClick={onRetake}>
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          Ambil Ulang Foto
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
        {cameraError ? (
          <div className="flex aspect-[4/3] flex-col items-center justify-center p-5 text-center text-white">
            <ShieldAlert className="mb-2 h-8 w-8 text-amber-400" strokeWidth={2} aria-hidden="true" />
            <p className="text-xs leading-relaxed text-slate-200">{cameraError}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3 border-slate-600 bg-slate-800 text-white hover:bg-slate-700"
              onClick={() => void startCamera()}
            >
              Coba Aktifkan Kamera
            </Button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className="aspect-[4/3] w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-900/75 px-3 py-2 text-[11px] text-white">
              <p className="truncate font-bold">{locationName}</p>
              <p className="tabular-nums text-slate-300">
                {latitude !== null && longitude !== null
                  ? `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
                  : "Menunggu GPS"}{" "}
                • Kamera Live (Galeri Terkunci)
              </p>
            </div>
          </>
        )}
      </div>

      <Button size="lg" className="w-full" onClick={handleCapture} disabled={!ready}>
        <Camera className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        <span>Ambil Foto Bukti Watermark</span>
      </Button>
    </div>
  );
}
