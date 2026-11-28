"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { getGoogleOAuthUrl, loginWithPassword, requestPasswordReset } from "@/actions/auth";
import { JogGingLogo } from "@/components/shared/JogGingLogo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

function GoogleGlyph() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
      />
    </svg>
  );
}

const ROLE_HOME: Record<string, string> = {
  plogger: "/home",
  operator: "/operator",
  partner: "/partner",
  admin: "/admin",
};

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [isResetting, startResetTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await loginWithPassword({ email, password });
      if (res.error || !res.data) {
        toast.error(res.error ?? "Email atau kata sandi salah.");
        return;
      }

      if (res.data.accountStatus === "pending") {
        toast.info("Akun Anda sedang menunggu persetujuan Super Admin.");
        router.push("/pending-approval");
        return;
      }

      if (res.data.accountStatus === "suspended") {
        toast.error("Akun Anda dinonaktifkan. Hubungi Super Admin JogGing.");
        return;
      }

      toast.success("Selamat datang kembali di JogGing.");
      router.push(ROLE_HOME[res.data.role] ?? "/home");
      router.refresh();
    });
  };

  const handleGoogleLogin = async () => {
    setIsGoogleLoading(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback`;
      const res = await getGoogleOAuthUrl({ redirectTo, role: "plogger" });
      if (res.error || !res.data) {
        toast.error(res.error ?? "Gagal memulai Google Sign-In.");
        setIsGoogleLoading(false);
        return;
      }
      window.location.href = res.data.url;
    } catch {
      toast.error("Terjadi kendala saat menghubungkan ke Google.");
      setIsGoogleLoading(false);
    }
  };

  const handlePasswordReset = (e: React.FormEvent) => {
    e.preventDefault();
    startResetTransition(async () => {
      const redirectTo = `${window.location.origin}/login`;
      const res = await requestPasswordReset({ email: resetEmail, redirectTo });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success("Tautan reset kata sandi telah dikirim ke email Anda.");
      setResetOpen(false);
      setResetEmail("");
    });
  };

  return (
    <main className="flex flex-1 flex-col justify-between px-6 py-8">
      <div>
        <div className="flex flex-col items-center text-center">
          <JogGingLogo size="lg" />
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900">
            Masuk ke JogGing
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Lanjutkan aksi lari bersihmu di Daerah Istimewa Yogyakarta.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="text-sm font-semibold text-slate-800">
              Email
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                placeholder="email@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="text-sm font-semibold text-slate-800">
                Kata Sandi
              </label>
              <button
                type="button"
                onClick={() => {
                  setResetEmail(email);
                  setResetOpen(true);
                }}
                className="text-xs font-semibold text-emerald-600 hover:underline"
              >
                Lupa Password?
              </button>
            </div>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                id="login-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                placeholder="Masukkan kata sandi"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-10 pr-11"
              />
              <button
                type="button"
                aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={isPending}>
            {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{isPending ? "Memproses..." : "Masuk"}</span>
          </Button>
        </form>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium text-slate-400">atau</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <Button
          variant="outline"
          size="lg"
          className="w-full"
          onClick={handleGoogleLogin}
          disabled={isGoogleLoading}
        >
          {isGoogleLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <GoogleGlyph />
          )}
          <span>Masuk dengan Google</span>
        </Button>
      </div>

      <footer className="mt-8 space-y-2 text-center text-sm text-slate-500">
        <p>
          Belum punya akun?{" "}
          <Link href="/register" className="font-bold text-emerald-600 hover:underline">
            Daftar sekarang
          </Link>
        </p>
        <p>
          <Link href="/welcome" className="text-xs text-slate-400 hover:text-slate-600">
            Lihat pengenalan JogGing
          </Link>
        </p>
      </footer>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pulihkan Kata Sandi</DialogTitle>
            <DialogDescription>
              Masukkan email akun JogGing Anda. Kami akan mengirimkan tautan untuk mengatur ulang kata sandi.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePasswordReset} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reset-email" className="text-sm font-semibold text-slate-800">
                Email Terdaftar
              </label>
              <Input
                id="reset-email"
                type="email"
                required
                placeholder="email@domain.com"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setResetOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isResetting}>
                {isResetting ? "Mengirim..." : "Kirim Tautan Reset"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}
