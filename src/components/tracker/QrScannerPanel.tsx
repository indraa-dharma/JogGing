"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Camera, CheckCircle2, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface ParsedQrData {
  qrReceiptCode: string;
  weightKg?: number;
  linerFillPercent?: number;
}

interface QrScannerPanelProps {
  mode: "iot_qr" | "event_master_qr";
  value: ParsedQrData | null;
  onDetected: (data: ParsedQrData) => void;
}

function parseQrRawText(raw: string): ParsedQrData {
  const trimmed = raw.trim();
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const code =
      typeof parsed.qr_receipt_code === "string"
        ? parsed.qr_receipt_code
        : typeof parsed.code === "string"
          ? parsed.code
          : trimmed;
    const weight =
      typeof parsed.weight_kg === "number" && parsed.weight_kg > 0
        ? parsed.weight_kg
        : typeof parsed.delta_w === "number" && parsed.delta_w > 0
          ? parsed.delta_w
          : undefined;
    const liner =
      typeof parsed.liner_fill_percent === "number"
        ? Math.min(100, Math.max(0, Math.round(parsed.liner_fill_percent)))
        : undefined;
    return { qrReceiptCode: code, weightKg: weight, linerFillPercent: liner };
  } catch {
    return { qrReceiptCode: trimmed };
  }
}

export function QrScannerPanel({ mode, value, onDetected }: QrScannerPanelProps) {
  const containerId = `qr-reader-${useId().replace(/:/g, "")}`;
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState(value?.qrReceiptCode ?? "");
  const [manualWeight, setManualWeight] = useState(value?.weightKg ? String(value.weightKg) : "0.5");

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore cleanup race
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => {
      void stopScanner();
    };
  }, []);

  const startScanner = async () => {
    setScanError(null);
    setScanning(true);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const qr = new Html5Qrcode(containerId);
      scannerRef.current = qr;
      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          const parsed = parseQrRawText(decodedText);
          onDetected(parsed);
          setManualCode(parsed.qrReceiptCode);
          if (parsed.weightKg) setManualWeight(String(parsed.weightKg));
          void stopScanner();
        },
        () => {
          // frame without QR code
        },
      );
    } catch {
      setScanError(
        "Kamera pemindai QR tidak dapat dibuka. Anda dapat memasukkan kode kuitansi QR secara manual di bawah.",
      );
      setScanning(false);
    }
  };

  const applyManualCode = () => {
    const clean = manualCode.trim();
    if (clean.length < 4) return;
    const parsed = parseQrRawText(clean);
    const weightNum = Number(manualWeight);
    onDetected({
      ...parsed,
      weightKg:
        mode === "iot_qr" && Number.isFinite(weightNum) && weightNum > 0
          ? weightNum
          : parsed.weightKg,
    });
  };

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-teal-200 bg-slate-900">
        <div id={containerId} className={scanning ? "min-h-[240px] w-full" : "hidden"} />
        {!scanning && (
          <div className="flex flex-col items-center justify-center px-4 py-6 text-center text-white">
            <QrCode className="mb-2 h-8 w-8 text-teal-400" strokeWidth={1.75} aria-hidden="true" />
            <p className="text-xs font-semibold text-white">
              {mode === "iot_qr"
                ? "Pindai TOTP Dynamic QR 30 detik pada layar Smart Drop-Box"
                : "Pindai QR Event Master dari Operator EO di pos finis"}
            </p>
            {scanError && <p className="mt-2 text-[11px] text-amber-300">{scanError}</p>}
            <Button
              variant="teal"
              size="lg"
              className="mt-4 w-full max-w-xs"
              onClick={() => void startScanner()}
            >
              <Camera className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Buka Pemindai QR</span>
            </Button>
          </div>
        )}
      </div>

      {scanning && (
        <Button variant="outline" size="sm" className="w-full" onClick={() => void stopScanner()}>
          Hentikan Kamera QR
        </Button>
      )}

      {value && (
        <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs text-teal-900">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <CheckCircle2 className="h-4 w-4 text-teal-600" strokeWidth={2} aria-hidden="true" />
            QR Terbaca: <code className="font-mono">{value.qrReceiptCode}</code>
          </span>
          {value.weightKg && (
            <span className="font-bold tabular-nums">{value.weightKg} kg</span>
          )}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
        <p className="text-xs font-semibold text-slate-700">
          Atau masukkan kode {mode === "iot_qr" ? "Kuitansi IoT QR" : "QR Event Master"}
        </p>
        <div className="flex gap-2">
          <Input
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder={mode === "iot_qr" ? "Contoh: IOT-TUGU-984210" : "Contoh: EVT-9A1B2C3D4E5F6A7B"}
            aria-label="Kode QR manual"
          />
          <Button variant="outline" onClick={applyManualCode}>
            Pakai
          </Button>
        </div>

        {mode === "iot_qr" && (
          <div className="flex items-center gap-2">
            <label htmlFor="iot-weight" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Berat ΔW (kg):
            </label>
            <Input
              id="iot-weight"
              type="number"
              step="0.05"
              min="0.05"
              max="20"
              value={manualWeight}
              onChange={(e) => {
                setManualWeight(e.target.value);
                const w = Number(e.target.value);
                if (manualCode.trim().length >= 4 && Number.isFinite(w) && w > 0) {
                  onDetected({
                    qrReceiptCode: manualCode.trim(),
                    weightKg: w,
                    linerFillPercent: value?.linerFillPercent,
                  });
                }
              }}
              className="h-9 w-28 tabular-nums"
            />
          </div>
        )}
      </div>
    </div>
  );
}
