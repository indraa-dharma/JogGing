"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Clock, LogOut, Mail, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { getCurrentProfile, logout } from "@/actions/auth";
import { JogGingLogo } from "@/components/shared/JogGingLogo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const ROLE_HOME: Record<string, string> = {
  plogger: "/home",
  operator: "/operator",
  partner: "/partner",
  admin: "/admin",
};

export default function PendingApprovalPage() {
  const router = useRouter();
  const [isChecking, startCheck] = useTransition();
  const [isLoggingOut, startLogout] = useTransition();

  const handleCheckStatus = () => {
    startCheck(async () => {
      const res = await getCurrentProfile();
      if (res.error || !res.data) {
        toast.error(res.error ?? "Sesi tidak ditemukan. Silakan masuk ulang.");
        router.push("/login");
        return;
      }

      if (res.data.account_status === "active") {
        toast.success("Akun Anda sudah disetujui! Mengarahkan ke dashboard.");
        router.push(ROLE_HOME[res.data.role] ?? "/home");
        router.refresh();
        return;
      }

      if (res.data.account_status === "suspended") {
        toast.error("Pendaftaran akun Anda ditolak atau dinonaktifkan.");
        return;
      }

      toast.info("Akun Anda masih dalam antrean verifikasi Super Admin.");
    });
  };

  const handleLogout = () => {
    startLogout(async () => {
      await logout();
      toast.success("Anda telah keluar dari akun.");
      router.push("/login");
      router.refresh();
    });
  };

  return (
    <main className="flex flex-1 flex-col justify-between px-6 py-8">
      <header className="flex items-center justify-center">
        <JogGingLogo size="md" showWordmark />
      </header>

      <section className="my-auto py-8">
        <Card>
          <CardContent className="flex flex-col items-center p-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-500">
              <Clock className="h-8 w-8" strokeWidth={2} aria-hidden="true" />
            </div>

            <Badge variant="amber" className="mt-4">
              Menunggu Verifikasi
            </Badge>

            <h1 className="mt-3 text-xl font-extrabold tracking-tight text-slate-900">
              Akun Sedang Diverifikasi
            </h1>

            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              Pendaftaran akun Komunitas/EO &amp; Mitra Bisnis sedang diverifikasi oleh Super Admin
              JogGing. Setelah disetujui, Anda dapat langsung mengakses portal institusional.
            </p>

            <div className="mt-6 flex w-full flex-col gap-2.5">
              <Button size="lg" className="w-full" onClick={handleCheckStatus} disabled={isChecking}>
                <RefreshCw
                  className={`h-4 w-4 ${isChecking ? "animate-spin" : ""}`}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>{isChecking ? "Memeriksa Status..." : "Cek Status"}</span>
              </Button>

              <Button asChild variant="outline" size="lg" className="w-full">
                <a href="mailto:admin@jogging.id?subject=Verifikasi%20Akun%20JogGing">
                  <Mail className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Hubungi Admin</span>
                </a>
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      <footer className="flex justify-center">
        <Button
          variant="ghost"
          className="text-slate-600 hover:text-red-600"
          onClick={handleLogout}
          disabled={isLoggingOut}
        >
          <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>{isLoggingOut ? "Keluar..." : "Keluar"}</span>
        </Button>
      </footer>
    </main>
  );
}
