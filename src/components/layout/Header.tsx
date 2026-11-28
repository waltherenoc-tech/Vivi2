"use client";


import { tr } from "@/lib/i18n";
import Link from "next/link";
import { Suspense, useState } from "react";
import { Bell, Crown, ShieldCheck, LayoutDashboard, LogOut, Menu, Plus, Search, Library, Upload, UserRound, Tv, Radio, Gift } from "lucide-react";
import { useEffect, useCallback } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { addContent } from "@/lib/data/registry";
import { channelToCreator, type ChannelRow } from "@/lib/services/remote";
import { useLibrary } from "@/lib/store/library";
import { useSession } from "@/lib/store/session";
import { usePremium } from "@/lib/billing/usePremium";
import { useIsAdmin } from "@/lib/useIsAdmin";
import { cn, timeAgo } from "@/lib/format";
import { Logo } from "../brand/Logo";
import { Avatar } from "../ui/Avatar";
import { MenuItem, Popover } from "../ui/Popover";
import { useToast } from "../ui/Toast";
import { SearchBar } from "./SearchBar";
import { PushToggle } from "../push/PushToggle";

interface Item { id: string; text: string; href: string; createdAt: string; actorName?: string; actorAvatar?: string; thumb?: string; unread: boolean }

/** Real notifications from Supabase for signed-in users; nothing otherwise. */
function useNotifications() {
  const { user, mode } = useSession();
  const { markNotificationsRead } = useLibrary();
  const [remote, setRemote] = useState<Item[] | null>(null);
  const sb = mode === "supabase" && user ? getSupabase() : null;

  const load = useCallback(async () => {
    if (!sb || !user) return setRemote(null);
    const { data } = await sb
      .from("notifications")
      .select("id, kind, read_at, created_at, video_id, actor:profiles!notifications_actor_id_fkey(name, handle, avatar_url), video:videos(title, thumbnail_url, playback_id, channels(*))")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30);
    type Row = { id: string; kind: string; read_at: string | null; created_at: string; video_id: string | null; actor: { name: string; handle: string; avatar_url: string | null } | null; video: { title: string; thumbnail_url: string | null; playback_id: string | null; channels: ChannelRow | null } | null };
    const rows = (data ?? []) as unknown as Row[];
    addContent({ creators: rows.flatMap((r) => (r.video?.channels ? [channelToCreator(r.video.channels)] : [])) });
    setRemote(
      rows.map((r) => {
        const who = r.actor?.name ?? tr("Someone");
        const text =
          r.kind === "upload" ? tr("{who} uploaded: {title}", { who, title: r.video?.title ?? tr("a new video") })
          : r.kind === "live" ? tr("{who} is live now", { who })
          : r.kind === "post" ? tr("{who} shared a new community post", { who })
          : r.kind === "referral" ? tr("{who} went Premium with your invite. You got a free month!", { who })
          : r.kind === "tip" ? tr("{who} sent you a tip", { who })
          : r.kind === "member" ? tr("{who} joined your membership", { who })
          : r.kind === "subscriber" ? tr("{who} subscribed to your channel", { who })
          : r.kind === "reply" ? r.video ? tr("{who} replied to your comment on \u201c{title}\u201d", { who, title: r.video.title }) : tr("{who} replied to your comment", { who })
          : tr("New activity on \u201c{title}\u201d", { title: r.video?.title ?? tr("your video") });
        const thumb = r.video?.thumbnail_url ?? (r.video?.playback_id ? `https://image.mux.com/${r.video.playback_id}/thumbnail.webp?width=192` : undefined);
        return { id: r.id, text, href: r.kind === "live" && r.actor ? `/live/${r.actor.handle}` : r.kind === "post" && r.actor ? `/channel/${r.actor.handle}?tab=community` : r.kind === "referral" ? "/invite" : r.video_id ? `/watch/${r.video_id}` : r.actor ? `/channel/${r.actor.handle}` : "/", createdAt: r.created_at, actorName: who, actorAvatar: r.actor?.avatar_url ?? undefined, thumb, unread: !r.read_at };
      }),
    );
  }, [sb, user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount / user change
    load();
  }, [load]);

  if (remote && sb) {
    return {
      items: remote,
      markRead: async (ids: string[]) => {
        setRemote((xs) => xs?.map((x) => (ids.includes(x.id) ? { ...x, unread: false } : x)) ?? null);
        await sb.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids);
      },
    };
  }
  return {
    items: [] as Item[],
    markRead: async (ids: string[]) => markNotificationsRead(ids),
  };
}

function Notifications() {
  const { items, markRead } = useNotifications();
  const unread = items.filter((n) => n.unread).length;
  return (
    <Popover
      label={tr("Notifications")}
      className="w-[min(92vw,380px)]"
      trigger={({ open, toggle }) => (
        <button onClick={toggle} aria-expanded={open} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} className="relative grid h-10 w-10 place-items-center rounded-full text-paper hover:bg-graphite">
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-volt px-1 text-[10px] font-bold text-volt-ink">{unread}</span>
          )}
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between border-b border-steel px-4 pb-2.5 pt-1.5">
            <p className="font-semibold">{tr("Notifications")}</p>
            <button onClick={() => markRead(items.filter((n) => n.unread).map((n) => n.id))} disabled={!unread} className="rounded-md px-2 py-1 text-xs font-medium text-volt hover:bg-steel disabled:text-mist disabled:hover:bg-transparent">
              {tr("Mark all as read")}
            </button>
          </div>
          <ul className="thin-scrollbar max-h-[60vh] overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-8 text-center text-sm text-fog">{tr("You're all caught up. New uploads from channels you follow show up here.")}</li>}
            {items.map((n) => (
              <li key={n.id}>
                <Link href={n.href} onClick={() => { if (n.unread) markRead([n.id]); close(); }} className="flex gap-3 px-4 py-3 hover:bg-steel">
                  <span className={cn("mt-3 h-1.5 w-1.5 shrink-0 rounded-full", n.unread ? "bg-volt" : "bg-transparent")} />
                  {n.actorName && <Avatar name={n.actorName} src={n.actorAvatar} size={36} />}
                  <span className="min-w-0 flex-1">
                    <span className={cn("line-clamp-3 text-[13px] leading-snug", n.unread ? "text-paper" : "text-fog")}>{n.text}</span>
                    <span className="mt-1 block text-xs text-mist" suppressHydrationWarning>{timeAgo(n.createdAt)}</span>
                  </span>
                  {n.thumb && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={n.thumb} alt="" className="h-[54px] w-24 shrink-0 rounded-md bg-charcoal object-cover" />
                  )}
                </Link>
              </li>
            ))}
          </ul>
          <PushToggle compact />
        </div>
      )}
    </Popover>
  );
}

function Account() {
  const { user, ready, signOut, mode } = useSession();
  const premium = usePremium();
  const isAdmin = useIsAdmin();
  const toast = useToast();
  if (!ready) return <div className="h-8 w-8 rounded-full bg-graphite" />;
  if (!user)
    return (
      <Link href="/sign-in" className="flex h-9 items-center gap-2 rounded-full border border-steel px-3 text-sm font-semibold text-paper hover:border-volt/60 hover:bg-graphite">
        <UserRound className="h-4 w-4 text-volt" />
        <span className="hidden sm:inline">{tr("Sign in")}</span>
      </Link>
    );
  return (
    <Popover
      label={tr("Account")}
      className="w-64"
      trigger={({ open, toggle }) => (
        <button onClick={toggle} aria-expanded={open} aria-label={tr("Account menu")} className="rounded-full p-0.5 hover:ring-2 hover:ring-steel">
          <Avatar name={user.name} src={user.avatarUrl} size={32} />
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="flex items-center gap-3 border-b border-steel px-4 pb-3 pt-2">
            <Avatar name={user.name} src={user.avatarUrl} size={40} />
            <div className="min-w-0">
              <p className="truncate font-semibold">{user.name}</p>
              <p className="truncate text-xs text-fog">@{user.handle}</p>
              {premium.premium && <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-volt px-2 py-px text-[11px] font-bold text-volt-ink"><Crown className="h-3 w-3" />{tr("Premium")}</p>}
              {mode === "demo" && <p className="mt-1 text-[11px] text-volt">{tr("Demo profile on this device")}</p>}
            </div>
          </div>
          <div className="py-1">
            {mode === "supabase" && <MenuItem icon={Tv} href={`/channel/${user.handle}`} onClick={close}>{tr("Your channel")}</MenuItem>}
            {mode === "supabase" && <MenuItem icon={LayoutDashboard} href="/studio" onClick={close}>{tr("Vivi2 Studio")}</MenuItem>}
            {isAdmin && <MenuItem icon={ShieldCheck} href="/admin" onClick={close}>{tr("Admin")}</MenuItem>}
            {mode === "supabase" && <MenuItem icon={Crown} href="/premium" onClick={close}>{premium.premium ? tr("Your Premium") : tr("Get Premium")}</MenuItem>}
            {mode === "supabase" && <MenuItem icon={Gift} href="/invite" onClick={close}>{tr("Invite & earn")}</MenuItem>}
            <MenuItem icon={Library} href="/library" onClick={close}>{tr("My Library")}</MenuItem>
            <MenuItem icon={Upload} href="/upload" onClick={close}>{tr("Upload video")}</MenuItem>
            <MenuItem icon={Radio} href="/studio?tab=live" onClick={close}>{tr("Go live")}</MenuItem>
            <MenuItem icon={LogOut} onClick={async () => { close(); await signOut(); toast(tr("Signed out")); }}>{tr("Sign out")}</MenuItem>
          </div>
        </>
      )}
    </Popover>
  );
}

export function Header({ onMenu }: { onMenu: () => void }) {
  const [mobileSearch, setMobileSearch] = useState(false);
  return (
    <header className="fixed inset-x-0 top-0 z-40 flex h-[var(--header-h)] items-center gap-2 bg-ink/90 px-2 backdrop-blur-xl sm:px-4">
      {mobileSearch ? (
        <div className="flex w-full md:hidden">
          <Suspense>
            <SearchBar autoFocus onBack={() => setMobileSearch(false)} onDone={() => setMobileSearch(false)} />
          </Suspense>
        </div>
      ) : null}

      <div className={cn("flex min-w-0 flex-1 items-center gap-2", mobileSearch && "hidden md:flex")}>
        <div className="flex shrink-0 items-center gap-2 md:w-[220px] lg:w-[228px]">
          <button onClick={onMenu} aria-label={tr("Toggle navigation")} className="hidden h-10 w-10 place-items-center rounded-full text-paper hover:bg-graphite md:grid">
            <Menu className="h-5 w-5" />
          </button>
          <Logo className="ml-1 md:ml-0" />
        </div>

        <div className="mx-auto hidden w-full max-w-[640px] md:block">
          <Suspense fallback={<div className="h-10 rounded-full border border-steel bg-charcoal" />}>
            <SearchBar />
          </Suspense>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <button onClick={() => setMobileSearch(true)} aria-label={tr("Search")} className="grid h-10 w-10 place-items-center rounded-full text-paper hover:bg-graphite md:hidden">
            <Search className="h-5 w-5" />
          </button>
          <Link href="/upload" className="hidden h-9 items-center gap-1.5 rounded-full bg-graphite pl-2.5 pr-3.5 text-sm font-semibold text-paper hover:bg-steel sm:flex">
            <Plus className="h-5 w-5 text-volt" />
            {tr("Create")}
          </Link>
          <Notifications />
          <Account />
        </div>
      </div>
    </header>
  );
}
