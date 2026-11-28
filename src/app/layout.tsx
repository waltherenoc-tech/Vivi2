import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";
import { ToastProvider } from "@/components/ui/Toast";
import { LibraryProvider } from "@/lib/store/library";
import { SessionProvider } from "@/lib/store/session";
import { I18nProvider } from "@/lib/i18n-provider";
import { ReferralCapture } from "@/components/invite/ReferralCapture";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  openGraph: { siteName: "Vivi2", type: "website" },
  twitter: { card: "summary_large_image" },
  title: { default: "Vivi2 — Videos that feel alive", template: "%s · Vivi2" },
  description: "Vivi2 is where creators share videos and Shorts, grow their subscribers and earn with Premium.",
  applicationName: "Vivi2",
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192" }], apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Vivi2", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#fafafa",
  colorScheme: "light",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="antialiased">
      <body>
        <I18nProvider>
        <SessionProvider>
          <LibraryProvider>
            <ToastProvider>
              <ReferralCapture />
              <AppShell>{children}</AppShell>
            </ToastProvider>
          </LibraryProvider>
        </SessionProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
