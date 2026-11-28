"use client";


import { tr } from "@/lib/i18n";
import { LangToggle } from "../ui/LangToggle";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { catalog } from "@/lib/services/catalog";
import { useCatalogVersion } from "@/lib/data/useCatalogVersion";
import { useLibrary } from "@/lib/store/library";
import { cn } from "@/lib/format";
import { Avatar } from "../ui/Avatar";
import { isActive, LIBRARY_NAV, PRIMARY_NAV, type NavItem } from "./nav-items";

function Item({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      title={collapsed ? tr(item.label) : undefined}
      className={cn(
        "group relative flex items-center rounded-xl text-sm transition-colors",
        collapsed ? "h-[60px] flex-col justify-center gap-1 px-1 text-[10px]" : "h-10 gap-4 px-3",
        active ? "bg-graphite font-semibold text-paper" : "text-fog hover:bg-charcoal hover:text-paper",
      )}
    >
      {active && !collapsed && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-volt" />}
      <Icon className={cn("h-5 w-5 shrink-0", active && "text-volt")} strokeWidth={active ? 2.4 : 1.8} />
      <span className={cn(collapsed && "max-w-full truncate")}>{tr(item.label)}</span>
    </Link>
  );
}

export function SidebarContent({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  useCatalogVersion();
  const { subscriptions, hydrated } = useLibrary();
  const subbed = subscriptions.map((id) => catalog.getCreator(id)).filter(Boolean);
  return (
    <nav aria-label={tr("Main")} className={cn("flex flex-col gap-1", collapsed ? "px-1" : "px-3")}>
      {PRIMARY_NAV.map((i) => <Item key={i.href} item={i} collapsed={collapsed} onNavigate={onNavigate} />)}
      <div className="my-3 h-px bg-steel/70" />
      {!collapsed && <p className="px-3 pb-1 text-[13px] font-semibold text-paper">{tr("You")}</p>}
      {LIBRARY_NAV.map((i) => <Item key={i.href} item={i} collapsed={collapsed} onNavigate={onNavigate} />)}
      {!collapsed && (
        <>
          <div className="my-3 h-px bg-steel/70" />
          <p className="px-3 pb-1 text-[13px] font-semibold text-paper">{tr("Subscriptions")}</p>
          {hydrated && subbed.length === 0 && (
            <p className="px-3 py-1 text-[13px] leading-relaxed text-mist">{tr("Channels you subscribe to show up here.")}</p>
          )}
          {subbed.slice(0, 8).map((c) => (
            <Link key={c!.id} href={`/channel/${c!.handle}`} onClick={onNavigate} className="flex h-10 items-center gap-3 rounded-xl px-3 text-sm text-fog hover:bg-charcoal hover:text-paper">
              <Avatar name={c!.name} src={c!.avatarUrl || undefined} size={24} />
              <span className="truncate">{c!.name}</span>
            </Link>
          ))}
          <div className="my-3 h-px bg-steel/70" />
          <LangToggle className="mx-3 mb-3" />
          <p className="px-3 text-[12px] leading-relaxed text-mist">
            <Link href="/terms" onClick={onNavigate} className="hover:text-paper">{tr("Terms")}</Link>{" · "}
            <Link href="/privacy" onClick={onNavigate} className="hover:text-paper">{tr("Privacy")}</Link>{" · "}
            <Link href="/guidelines" onClick={onNavigate} className="hover:text-paper">{tr("Guidelines")}</Link>
          </p>
          <p className="px-3 pb-6 pt-1 text-[12px] leading-relaxed text-mist">
            {tr("Vivi2. Videos that feel alive.")}
          </p>
        </>
      )}
    </nav>
  );
}

export function Sidebar({ collapsed }: { collapsed: boolean }) {
  return (
    <aside
      className={cn(
        "thin-scrollbar fixed bottom-0 left-0 top-[var(--header-h)] z-30 hidden overflow-y-auto bg-ink pt-2 md:block",
        collapsed ? "w-[76px]" : "w-[76px] lg:w-[244px]",
      )}
    >
      {/* Tablet always shows the rail; desktop follows the collapse setting. */}
      <div className={cn(collapsed ? "block" : "block lg:hidden")}>
        <SidebarContent collapsed />
      </div>
      {!collapsed && (
        <div className="hidden lg:block">
          <SidebarContent />
        </div>
      )}
    </aside>
  );
}
