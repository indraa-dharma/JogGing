import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "JogGing | Jogja Plogging",
    template: "%s | JogGing",
  },
  description:
    "Platform plogging berkelanjutan Daerah Istimewa Yogyakarta berbasis Smart IoT Drop-Box dan jaringan mitra DIY.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "JogGing",
  },
  icons: {
    icon: "/images/logo-jogging.png",
    apple: "/images/logo-jogging.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#10B981",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${plusJakartaSans.variable} h-full antialiased`}>
      <body className="min-h-full bg-slate-100 text-slate-900 font-sans">
        {children}
        <Toaster
          position="top-center"
          richColors
          closeButton
          toastOptions={{
            className: "font-sans rounded-xl border border-slate-200",
          }}
        />
      </body>
    </html>
  );
}
