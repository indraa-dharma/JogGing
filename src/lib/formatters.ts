export type PinCategory =
  | "smart_dropbox"
  | "bank_sampah"
  | "mitra_kafe"
  | "depo_pemkot"
  | "event_temp"
  | "wild_hotspot";

export const DIY_DISTRICTS = [
  "Kota Yogyakarta",
  "Sleman",
  "Bantul",
  "Kulon Progo",
  "Gunungkidul",
] as const;

export const PIN_CATEGORY_META: Record<
  PinCategory,
  {
    label: string;
    shortLabel: string;
    hex: string;
    bgSoft: string;
    textColor: string;
    borderColor: string;
    channelLabel: string;
  }
> = {
  smart_dropbox: {
    label: "Smart IoT Drop-Box",
    shortLabel: "Smart IoT",
    hex: "#0D9488",
    bgSoft: "bg-teal-50",
    textColor: "text-teal-700",
    borderColor: "border-teal-200",
    channelLabel: "Smart IoT QR (24 Jam)",
  },
  bank_sampah: {
    label: "Bank Sampah / TPS3R",
    shortLabel: "Bank Sampah",
    hex: "#10B981",
    bgSoft: "bg-emerald-50",
    textColor: "text-emerald-700",
    borderColor: "border-emerald-200",
    channelLabel: "Foto Watermark Mitra",
  },
  mitra_kafe: {
    label: "Mitra Kafe & Running Spot",
    shortLabel: "Mitra Kafe",
    hex: "#0EA5E9",
    bgSoft: "bg-sky-50",
    textColor: "text-sky-700",
    borderColor: "border-sky-200",
    channelLabel: "Foto Watermark Mitra",
  },
  depo_pemkot: {
    label: "Depo / TPS Pemkot",
    shortLabel: "Depo Pemkot",
    hex: "#F59E0B",
    bgSoft: "bg-amber-50",
    textColor: "text-amber-800",
    borderColor: "border-amber-200",
    channelLabel: "Foto Watermark Resmi",
  },
  event_temp: {
    label: "Finis Event Temporer",
    shortLabel: "Pos Finis Event",
    hex: "#8B5CF6",
    bgSoft: "bg-violet-50",
    textColor: "text-violet-700",
    borderColor: "border-violet-200",
    channelLabel: "QR Event Master / Foto",
  },
  wild_hotspot: {
    label: "Hotspot Sampah Liar",
    shortLabel: "Hotspot 1,5x",
    hex: "#EF4444",
    bgSoft: "bg-red-50",
    textColor: "text-red-700",
    borderColor: "border-red-200",
    channelLabel: "Zona Bonus 1,5x Poin",
  },
};

export const CLOSED_PIN_HEX = "#94A3B8";

const DAY_NAMES_ID: Record<number, string> = {
  1: "Sen",
  2: "Sel",
  3: "Rab",
  4: "Kam",
  5: "Jum",
  6: "Sab",
  7: "Min",
};

export function formatOpenDays(days: number[]): string {
  if (!days || days.length === 0) return "Jadwal belum diatur";
  const sorted = Array.from(new Set(days)).sort((a, b) => a - b);
  if (sorted.length === 7) return "Setiap hari";
  if (sorted.join(",") === "1,2,3,4,5") return "Senin - Jumat";
  if (sorted.join(",") === "1,2,3,4,5,6") return "Senin - Sabtu";
  if (sorted.join(",") === "6,7") return "Sabtu - Minggu";
  return sorted.map((d) => DAY_NAMES_ID[d] ?? String(d)).join(", ");
}

export function formatTimeShort(timeStr: string): string {
  if (!timeStr) return "00:00";
  const [hh = "00", mm = "00"] = timeStr.split(":");
  return `${hh.padStart(2, "0")}:${mm.padStart(2, "0")}`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatPace(durationSec: number, distanceKm: number): string {
  if (distanceKm < 0.05 || durationSec <= 0) return "--'--\"";
  const paceMin = durationSec / 60 / distanceKm;
  if (!Number.isFinite(paceMin) || paceMin > 99) return "--'--\"";
  const mins = Math.floor(paceMin);
  const secs = Math.round((paceMin - mins) * 60);
  if (secs === 60) return `${mins + 1}'00"`;
  return `${mins}'${String(secs).padStart(2, "0")}"`;
}

export function formatNumberId(value: number, maxFractionDigits = 0): string {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: maxFractionDigits > 0 ? Math.min(1, maxFractionDigits) : 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

export function formatWibDateTime(iso: string | Date): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date) + " WIB"
  );
}

export function formatWibDate(iso: string | Date): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatPeriodMonthId(periodMonth: string): string {
  const [y, m] = periodMonth.split("-").map(Number);
  if (!y || !m) return periodMonth;
  const date = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "JG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getGoogleMapsDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
}

export const BADGE_CATALOG: Record<
  string,
  { title: string; description: string }
> = {
  first_plog: {
    title: "First Plog",
    description: "Menyelesaikan sesi plogging terverifikasi pertama di DIY",
  },
  "5kg_hero": {
    title: "5kg Hero",
    description: "Mengumpulkan total 5 kg sampah terpilah sepanjang waktu",
  },
  jogja_clean_warrior: {
    title: "Jogja Clean Warrior",
    description: "Mencapai akumulasi 20 kg sampah terpilah untuk Yogyakarta",
  },
  "5x_event_finisher": {
    title: "5x Event Finisher",
    description: "Menyelesaikan 5 event plogging komunitas resmi",
  },
};
