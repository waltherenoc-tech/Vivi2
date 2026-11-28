"use client";


import { tr } from "@/lib/i18n";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { useLibrary } from "@/lib/store/library";
import { loadFeed } from "@/lib/services/remote";
import { cn } from "@/lib/format";
import { Logo } from "../brand/Logo";
import { Header } from "./Header";
import { MobileNav } from "./MobileNav";
import { OfflineSupport } from "./OfflineSupport";
import { Sidebar, SidebarContent } from "./Sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  const { sidebarCollapsed, setSidebarCollapsed } = useLibrary();
  const [drawer, setDrawer] = useState(false);
  const pathname = usePathname();
  // Watch and Shorts pages use the full width; navigation lives in the drawer there.
  const immersive = pathname.startsWith("/watch/") || pathname.startsWith("/yt/") || pathname.startsWith("/shorts");

  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setDrawer(false);
  }

  useEffect(() => {
    loadFeed();
  }, []);

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer]);

  function onMenu() {
    if (immersive || window.innerWidth < 1024) setDrawer((d) => !d);
    else setSidebarCollapsed(!sidebarCollapsed);
  }

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[100] focus:rounded-full focus:bg-volt focus:px-4 focus:py-2 focus:text-volt-ink">
        {tr("Skip to content")}
      </a>
      <Header onMenu={onMenu} />
      {!immersive && <Sidebar collapsed={sidebarCollapsed} />}

      {drawer && (
        <div className="fixed inset-0 z-[60] animate-fade-in bg-black/60" onClick={() => setDrawer(false)}>
          <div className="thin-scrollbar h-full w-[264px] overflow-y-auto border-r border-steel bg-ink" onClick={(e) => e.stopPropagation()}>
            <div className="flex h-[var(--header-h)] items-center gap-2 px-4">
              <button aria-label={tr("Close navigation")} onClick={() => setDrawer(false)} className="grid h-10 w-10 place-items-center rounded-full hover:bg-graphite">
                <X className="h-5 w-5" />
              </button>
              <Logo />
            </div>
            <SidebarContent onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}

      <main
        id="main"
        className={cn(
          "min-h-dvh pt-[var(--header-h)] pb-[calc(var(--mobile-nav-h)+env(safe-area-inset-bottom)+28px)] md:pb-10",
          !immersive && (sidebarCollapsed ? "md:pl-[76px]" : "md:pl-[76px] lg:pl-[244px]"),
          pathname.startsWith("/shorts") && "pb-0 md:pb-0",
        )}
      >
        {children}
      </main>
      <MobileNav />
      <OfflineSupport />
    </>
  );
}
