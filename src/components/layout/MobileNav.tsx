"use client";


import { tr } from "@/lib/i18n";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Library, Plus, Users, Zap } from "lucide-react";
import { cn } from "@/lib/format";
import { isActive } from "./nav-items";

const items = [
  { href: "/", label: "Home", icon: Home },
  { href: "/shorts", label: "Shorts", icon: Zap },
  { href: "/upload", label: "Create", icon: Plus, primary: true },
  { href: "/subscriptions", label: "Following", icon: Users },
  { href: "/library", label: "You", icon: Library },
];

/** Floating pill tab bar for phones. */
export function MobileNav() {
  const pathname = usePathname();
  const onShorts = pathname.startsWith("/shorts");
  return (
    <nav
      aria-label={tr("Primary")}
      className={cn(
        "fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+8px)] z-40 flex h-[var(--mobile-nav-h)] items-center rounded-[26px] px-1.5 md:hidden",
        onShorts
          ? "theme-dark bg-black/70 ring-1 ring-white/10 backdrop-blur-xl"
          : "bg-white/85 shadow-[0_10px_30px_-10px_rgba(17,18,26,.35)] ring-1 ring-black/5 backdrop-blur-xl",
      )}
    >
      {items.map(({ href, label, icon: Icon, primary }) => {
        const active = isActive(pathname, href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined} className="flex h-full flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px]">
            {primary ? (
              <span className="grid h-11 w-11 place-items-center rounded-full bg-lens text-white shadow-[0_6px_16px_-4px_rgba(255,31,143,.55)]">
                <Icon className="h-6 w-6" strokeWidth={2.6} />
              </span>
            ) : (
              <span className={cn("grid h-8 w-12 place-items-center rounded-full transition-colors", active && "bg-volt/12")}>
                <Icon className={cn("h-[21px] w-[21px]", active ? "text-volt" : "text-paper")} strokeWidth={active ? 2.4 : 1.9} />
              </span>
            )}
            <span className={cn(active ? "font-semibold text-paper" : "text-fog", primary && "sr-only")}>{tr(label)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
