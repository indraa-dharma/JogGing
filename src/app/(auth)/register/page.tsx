"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Footprints, Info, Loader2, Users } from "lucide-react";
import { toast } from "sonner";
import { getGoogleOAuthUrl, registerWithPassword } from "@/actions/auth";
import { JogGingLogo } from "@/components/shared/JogGingLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type RegisterRole = "plogger" | "operator" | "partner";

const ROLES: Array<{
  value: RegisterRole;
  title: string;
  subtitle: string;
  icon: typeof Footprints;
}> = [
  {
    value: "plogger",
    title: "Pelari",
    subtitle: "Langsung aktif",
    icon: Footprints,
  },
  {
    value: "operator",
    title: "Komunitas / EO",
    subtitle: "Kelola Event",
    icon: Users,
  },
  {
    value: "partner",
    title: "Mitra Bisnis",
    subtitle: "Titik & ESG",
    icon: Building2,
  },
];

export default function RegisterPage() {
  const router = useRouter();
  const [role, setRole] = useState<RegisterRole>("plogger");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isPending, startTransition] = useTransition();
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await registerWithPassword({
        fullName,
        email,
        password,
        role,
      });

      if (res.error || !res.data) {
        toast.error(res.error ?? "Gagal membuat akun.");
        return;
      }

      if (res.data.accountStatus === "pending") {
        toast.success("Pendaftaran terkirim. Menunggu verifikasi Super Admin.");
        router.push("/pending-approval");
      } else {
        toast.success("Akun pelari berhasil dibuat. Selamat bergabung di JogGing!");
        router.push("/home");
      }
      router.refresh();
    });
  };

  const handleGoogleRegister = async () => {
    setIsGoogleLoading(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback`;
      const res = await getGoogleOAuthUrl({ redirectTo, role });
      if (res.error || !res.data) {
        toast.error(res.error ?? "Gagal memulai pendaftaran Google.");
        setIsGoogleLoading(false);
        return;
      }
      window.location.href = res.data.url;
    } catch {
      toast.error("Gagal menghubungi layanan Google OAuth.");
      setIsGoogleLoading(false);
    }
  };

  return (
    <main className="flex flex-1 flex-col justify-between px-6 py-6">
      <div>
        <header className="flex items-center justify-between">
          <JogGingLogo size="md" showWordmark />
          <Link href="/login" className="text-sm font-semibold text-emerald-600 hover:underline">
            Masuk
          </Link>
        </header>

        <div className="mt-6">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Buat Akun JogGing
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Pilih peran sesuai kontribusimu dalam ekosistem plogging DIY.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-slate-800">Pilih Peran</legend>
            <div className="grid grid-cols-3 gap-2">
              {ROLES.map((item) => {
                const Icon = item.icon;
                const selected = role === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setRole(item.value)}
                    className={cn(
                      "flex flex-col items-center rounded-xl border p-3 text-center transition-colors",
                      selected
                        ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    <Icon
                      className={cn(
                        "mb-1.5 h-5 w-5",
                        selected ? "text-emerald-600" : "text-slate-500",
                      )}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-bold leading-tight">{item.title}</span>
                    <span className="mt-0.5 text-[11px] text-slate-500">{item.subtitle}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {role !== "plogger" && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" strokeWidth={2} aria-hidden="true" />
              <p>
                Akun {role === "operator" ? "Komunitas / EO" : "Mitra Bisnis"} memerlukan verifikasi
                Super Admin sebelum akses dashboard dibuka.
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="reg-name" className="text-sm font-semibold text-slate-800">
              {role === "plogger" ? "Nama Lengkap" : "Nama Instansi / Komunitas"}
            </label>
            <Input
              id="reg-name"
              type="text"
              required
              minLength={2}
              placeholder={
                role === "plogger"
                  ? "Nama lengkap Anda"
                  : role === "operator"
                    ? "Contoh: Komunitas Lari Sleman"
                    : "Contoh: Kafe Kopi Hijau Jogja"
              }
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-email" className="text-sm font-semibold text-slate-800">
              Email
            </label>
            <Input
              id="reg-email"
              type="email"
              required
              autoComplete="email"
              placeholder="email@domain.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-password" className="text-sm font-semibold text-slate-800">
              Kata Sandi
            </label>
            <Input
              id="reg-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Minimal 8 karakter"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={isPending}>
            {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{isPending ? "Mendaftarkan..." : "Buat Akun"}</span>
          </Button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium text-slate-400">atau</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <Button
          variant="outline"
          size="lg"
          className="w-full"
          onClick={handleGoogleRegister}
          disabled={isGoogleLoading}
        >
          {isGoogleLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          <span>Daftar Cepat dengan Google</span>
        </Button>
      </div>

      <p className="mt-6 text-center text-sm text-slate-500">
        Sudah memiliki akun?{" "}
        <Link href="/login" className="font-bold text-emerald-600 hover:underline">
          Masuk di sini
        </Link>
      </p>
    </main>
  );
}
