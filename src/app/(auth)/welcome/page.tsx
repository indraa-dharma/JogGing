"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, MapPin, QrCode, Trophy } from "lucide-react";
import { JogGingLogo } from "@/components/shared/JogGingLogo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const SLIDES = [
  {
    id: "run",
    title: "Lari Sehat, Jaga Kebersihan Jogja",
    description:
      "Ubah rutinitas jogging pagi di Tugu, UGM, atau Alun-Alun menjadi aksi plogging terukur dengan pelacakan GPS real-time.",
    highlight: "Rute & Jarak Tercatat Otomatis",
    icon: MapPin,
  },
  {
    id: "dropoff",
    title: "Setor di Smart Drop-Box & Titik Mitra DIY",
    description:
      "Temukan 5 Smart IoT Drop-Box 24 jam dan puluhan titik mitra Bank Sampah, Kafe, serta Depo Pemkot yang sedang buka di sekitarmu.",
    highlight: "Geofencing 50m & Verifikasi Jalur Ganda",
    icon: QrCode,
  },
  {
    id: "leaderboard",
    title: "Kumpulkan EcoPoints & Menangkan Hadiah",
    description:
      "Raih 500 poin/kg botol PET bersih, aktifkan bonus Vest +10%, lewati Hotspot 1,5x, dan kejar peringkat Top 10 bulanan DIY.",
    highlight: "Reset Klasemen Setiap Tanggal 1 WIB",
    icon: Trophy,
  },
];

function SlideIllustration({ slideId }: { slideId: string }) {
  if (slideId === "run") {
    return (
      <svg viewBox="0 0 320 200" className="h-44 w-full" fill="none" aria-hidden="true">
        <rect width="320" height="200" rx="20" fill="#F8FAFC" />
        {/* Stylized Tugu Jogja Silhouette */}
        <path d="M160 28L164 46H156L160 28Z" fill="#0F172A" />
        <rect x="151" y="46" width="18" height="10" rx="2" fill="#F59E0B" />
        <rect x="147" y="56" width="26" height="58" rx="3" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
        <rect x="139" y="114" width="42" height="14" rx="3" fill="#E2E8F0" stroke="#0F172A" strokeWidth="2" />
        <rect x="129" y="128" width="62" height="12" rx="3" fill="#CBD5E1" stroke="#0F172A" strokeWidth="2" />
        {/* GPS Route Polyline */}
        <path
          d="M36 164C76 164 84 128 118 140C152 152 192 162 224 126C244 103 262 84 284 78"
          stroke="#10B981"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray="1 0"
        />
        <circle cx="36" cy="164" r="7" fill="#0EA5E9" stroke="#FFFFFF" strokeWidth="3" />
        <circle cx="284" cy="78" r="14" fill="#0EA5E9" fillOpacity="0.16" stroke="#0EA5E9" strokeWidth="1.5" strokeDasharray="3 3" />
        <circle cx="284" cy="78" r="7" fill="#10B981" stroke="#FFFFFF" strokeWidth="3" />
      </svg>
    );
  }

  if (slideId === "dropoff") {
    return (
      <svg viewBox="0 0 320 200" className="h-44 w-full" fill="none" aria-hidden="true">
        <rect width="320" height="200" rx="20" fill="#F8FAFC" />
        {/* Smart IoT Drop-Box */}
        <rect x="70" y="38" width="84" height="124" rx="14" fill="#FFFFFF" stroke="#0D9488" strokeWidth="3" />
        <rect x="84" y="54" width="56" height="32" rx="6" fill="#F0FDFA" stroke="#0D9488" strokeWidth="2" />
        <rect x="96" y="62" width="12" height="12" rx="2" fill="#0D9488" />
        <rect x="114" y="62" width="14" height="5" rx="1.5" fill="#10B981" />
        <rect x="114" y="71" width="10" height="5" rx="1.5" fill="#0EA5E9" />
        <rect x="88" y="102" width="48" height="10" rx="5" fill="#0D9488" />
        <rect x="94" y="128" width="36" height="18" rx="4" fill="#CCFBF1" />
        {/* Partner Cafe & Bank Sampah Pins */}
        <circle cx="222" cy="74" r="24" fill="#E0F2FE" stroke="#0EA5E9" strokeWidth="2.5" />
        <path d="M214 70H230V79C230 82.5 227 85 222 85C217 85 214 82.5 214 79V70Z" fill="#0EA5E9" />
        <circle cx="222" cy="136" r="22" fill="#D1FAE5" stroke="#10B981" strokeWidth="2.5" />
        <path d="M215 136L220 141L230 131" stroke="#059669" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M158 88H194" stroke="#94A3B8" strokeWidth="2" strokeDasharray="4 4" />
        <path d="M158 134H196" stroke="#94A3B8" strokeWidth="2" strokeDasharray="4 4" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 320 200" className="h-44 w-full" fill="none" aria-hidden="true">
      <rect width="320" height="200" rx="20" fill="#F8FAFC" />
      {/* Top 3 Podium */}
      <rect x="64" y="106" width="54" height="58" rx="10" fill="#E2E8F0" />
      <rect x="133" y="76" width="54" height="88" rx="10" fill="#10B981" />
      <rect x="202" y="118" width="54" height="46" rx="10" fill="#FDE68A" />
      <text x="91" y="140" textAnchor="middle" fill="#334155" fontSize="18" fontWeight="800">2</text>
      <text x="160" y="124" textAnchor="middle" fill="#FFFFFF" fontSize="22" fontWeight="800">1</text>
      <text x="229" y="146" textAnchor="middle" fill="#92400E" fontSize="18" fontWeight="800">3</text>
      <circle cx="160" cy="52" r="14" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="2.5" />
      <path d="M154 52L158 56L167 47" stroke="#D97706" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function WelcomePage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const current = SLIDES[step];
  const Icon = current.icon;
  const isLast = step === SLIDES.length - 1;

  const handleNext = () => {
    if (isLast) {
      router.push("/login");
    } else {
      setStep((s) => s + 1);
    }
  };

  return (
    <main className="flex flex-1 flex-col justify-between px-6 py-6">
      <header className="flex items-center justify-between">
        <JogGingLogo size="sm" showWordmark />
        <Link
          href="/login"
          className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          Lewati
        </Link>
      </header>

      <section className="my-auto py-6">
        <div className="mb-6 flex justify-center">
          <JogGingLogo size="lg" />
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <SlideIllustration slideId={current.id} />
        </div>

        <div className="mt-6 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
            <Icon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            <span>{current.highlight}</span>
          </div>

          <h1 className="mt-4 text-2xl font-extrabold leading-tight tracking-tight text-slate-900">
            {current.title}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-500">{current.description}</p>
        </div>
      </section>

      <footer className="space-y-4 pb-2">
        <div className="flex items-center justify-center gap-2" role="tablist" aria-label="Slide pengenalan">
          {SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={idx === step}
              aria-label={`Slide ${idx + 1}: ${slide.title}`}
              onClick={() => setStep(idx)}
              className={cn(
                "h-2.5 rounded-full transition-all",
                idx === step ? "w-8 bg-emerald-500" : "w-2.5 bg-slate-200 hover:bg-slate-300",
              )}
            />
          ))}
        </div>

        <Button size="lg" className="w-full" onClick={handleNext}>
          <span>{isLast ? "Mulai Sekarang" : "Lanjut"}</span>
          <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </Button>

        <p className="text-center text-xs text-slate-500">
          Sudah punya akun?{" "}
          <Link href="/login" className="font-bold text-emerald-600 hover:underline">
            Masuk di sini
          </Link>
        </p>
      </footer>
    </main>
  );
}
