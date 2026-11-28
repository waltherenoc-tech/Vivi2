"use client";


import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { WifiOff } from "lucide-react";

/** Registers the service worker and shows a bar pointing to Downloads when offline. */
export function OfflineSupport() {
  const [online, setOnline] = useState(true);
  const pathname = usePathname();
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
    const set = () => setOnline(navigator.onLine);
    set();
    window.addEventListener("online", set);
    window.addEventListener("offline", set);
    return () => {
      window.removeEventListener("online", set);
      window.removeEventListener("offline", set);
    };
  }, []);
  if (online || pathname === "/downloads") return null;
  return (
    <Link
      href="/downloads"
      className="fixed inset-x-3 bottom-[calc(var(--mobile-nav-h)+env(safe-area-inset-bottom)+18px)] z-50 flex items-center gap-2 rounded-2xl bg-paper px-4 py-3 text-sm font-semibold text-ink shadow-lg md:inset-x-auto md:bottom-6 md:left-6"
    >
      <WifiOff className="h-4 w-4" /> {tr("No internet. Watch your downloads")}
    </Link>
  );
}
