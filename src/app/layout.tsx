import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { AuthProvider } from "@/contexts/AuthContext";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";
import { InstallPwaBanner } from "@/components/pwa/InstallPwaBanner";

export const viewport: Viewport = {
  themeColor: "#002F6C",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  applicationName: "Sistema de Escalas IASD",
  title: "Sistema de Escalas IASD",
  description:
    "Gestão inteligente e compartilhamento de escalas eclesiásticas para a Igreja Adventista do Sétimo Dia",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Escala7 IASD",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/icons/icon-192x192.png",
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" className="h-full">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900 antialiased">
        <AuthProvider>
          <PwaRegistrar />
          <Header />
          <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 py-4 sm:p-6 lg:p-8">
            {children}
          </main>
          <Footer />
          <InstallPwaBanner />
        </AuthProvider>
      </body>
    </html>
  );
}