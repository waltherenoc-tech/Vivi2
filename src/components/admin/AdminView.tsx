"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Ban, Check, Flag, Loader2, MessageSquare, Search, ShieldAlert, ShieldCheck, Trash2, Users, Video, X } from "lucide-react";
import { tr } from "@/lib/i18n";
import { authedFetch } from "@/lib/services/remote";
import { useIsAdmin } from "@/lib/useIsAdmin";
import { cn, formatCount, timeAgo } from "@/lib/format";
import { Avatar } from "../ui/Avatar";
import { EmptyState } from "../ui/EmptyState";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";

type Tab = "overview" | "reports" | "creators";
interface Report {
  id: string;
  reason: string;
  status: string;
  created_at: string;
  video_id: string | null;
  comment_id: string | null;
  reporter: { handle: string; name: string } | null;
  video: { id: string; title: string; thumbnail_url: string | null; playback_id: string | null; removed_at: string | null; channel: { id: string; handle: string; name: string; owner_id: string } | null } | null;
  comment: { id: string; body: string; user_id: string; video_id: string; author: { handle: string; name: string } | null } | null;
}
interface ChannelRow { id: string; handle: string; name: string; avatar_url: string | null; verified: boolean; subscriber_count: number; owner_id: string; banned: boolean }

const card = "rounded-[var(--radius-card)] bg-charcoal p-4 ring-1 ring-steel";
const btn = "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold disabled:opacity-50";

export function AdminView() {
  const isAdmin = useIsAdmin();
  const [tab, setTab] = useState<Tab>("reports");

  if (isAdmin === null) return <div className="mx-auto max-w-[1100px] space-y-4 px-4 py-8"><Skeleton className="h-10 w-48" /><Skeleton className="h-40 w-full" /></div>;
  if (!isAdmin)
    return <EmptyState icon={ShieldAlert} title={tr("Admins only")} body={tr("Sign in with an admin account to open this page. Admins are set with ADMIN_EMAILS on the server.")} action={<Link href="/sign-in?next=/admin" className="inline-flex h-10 items-center rounded-full bg-volt px-5 text-sm font-semibold text-volt-ink">{tr("Sign in")}</Link>} />;

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-12 pt-6 sm:px-6">
      <h1 className="flex items-center gap-2 font-display text-[30px] font-extrabold tracking-[-0.035em]"><ShieldCheck className="h-7 w-7" />{tr("Admin")}</h1>
      <div role="tablist" className="mt-5 flex gap-2">
        {(["reports", "creators", "overview"] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("h-9 rounded-full px-4 text-sm font-semibold", tab === t ? "bg-volt text-volt-ink" : "bg-charcoal ring-1 ring-steel")}>
            {t === "reports" ? tr("Reports") : t === "creators" ? tr("Creators") : tr("Overview")}
          </button>
        ))}
      </div>
      <div className="mt-6">{tab === "overview" ? <Overview /> : tab === "reports" ? <Reports /> : <Creators />}</div>
    </div>
  );
}

function Overview() {
  const [d, setD] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    authedFetch("/api/admin/overview", { cache: "no-store" }).then((r) => r.json()).then(setD).catch(() => setD({}));
  }, []);
  const items: [string, string, typeof Users][] = [
    ["users", tr("Accounts"), Users],
    ["channels", tr("Channels"), Video],
    ["videos", tr("Live videos"), Video],
    ["openReports", tr("Open reports"), Flag],
    ["premium", tr("Premium members"), BadgeCheck],
    ["banned", tr("Banned accounts"), Ban],
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {items.map(([k, label, I]) => (
        <div key={k} className={card}>
          <p className="flex items-center gap-2 text-sm text-fog"><I className="h-4 w-4" />{label}</p>
          <p className="mt-2 font-display text-3xl font-extrabold">{d ? formatCount(d[k] ?? 0) : "…"}</p>
        </div>
      ))}
    </div>
  );
}

function Reports() {
  const toast = useToast();
  const [status, setStatus] = useState<"open" | "resolved" | "dismissed">("open");
  const [list, setList] = useState<Report[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    authedFetch(`/api/admin/reports?status=${status}`, { cache: "no-store" }).then((r) => r.json()).then((j) => setList(j.reports ?? [])).catch(() => setList([]));
  }, [status]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset while the new list loads
    setList(null);
    load();
  }, [load]);

  async function act(r: Report, action: string, userId?: string) {
    setBusy(r.id + action);
    const res = await authedFetch(`/api/admin/reports/${r.id}`, { method: "POST", body: JSON.stringify({ action, userId }) });
    setBusy(null);
    if (!res.ok) return toast(tr("That didn't work. Try again."), { tone: "error" });
    toast(tr("Done"));
    load();
  }

  return (
    <div>
      <div className="mb-4 flex gap-2 text-sm">
        {(["open", "resolved", "dismissed"] as const).map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={cn("h-8 rounded-full px-3 font-medium", status === s ? "bg-paper text-ink" : "bg-graphite")}>
            {s === "open" ? tr("Open") : s === "resolved" ? tr("Resolved") : tr("Dismissed")}
          </button>
        ))}
      </div>
      {!list ? (
        <Skeleton className="h-32 w-full" />
      ) : list.length === 0 ? (
        <EmptyState icon={Check} title={status === "open" ? tr("No open reports") : tr("Nothing here")} body={status === "open" ? tr("When someone reports a video or a comment, it shows up here for you to review.") : tr("Reports you handle show up here.")} />
      ) : (
        <ul className="space-y-3">
          {list.map((r) => {
            const ownerId = r.video?.channel?.owner_id ?? r.comment?.user_id;
            return (
              <li key={r.id} className={card}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm"><span className="rounded-full bg-danger/10 px-2 py-0.5 font-semibold text-danger">{r.reason}</span></p>
                  <p className="text-xs text-mist" suppressHydrationWarning>{tr("Reported by")} @{r.reporter?.handle ?? "?"} · {timeAgo(r.created_at)}</p>
                </div>
                {r.video && (
                  <Link href={`/watch/${r.video.id}`} target="_blank" className="mt-3 flex gap-3 rounded-xl p-2 hover:bg-graphite">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={r.video.thumbnail_url || (r.video.playback_id ? `https://image.mux.com/${r.video.playback_id}/thumbnail.webp?width=320` : "")} alt="" className="aspect-video w-36 shrink-0 rounded-lg bg-graphite object-cover" />
                    <span className="min-w-0">
                      <span className="line-clamp-2 font-semibold">{r.video.title}</span>
                      <span className="mt-1 block text-sm text-fog">@{r.video.channel?.handle}</span>
                      {r.video.removed_at && <span className="mt-1 inline-block rounded-full bg-graphite px-2 py-0.5 text-xs">{tr("Removed")}</span>}
                    </span>
                  </Link>
                )}
                {r.comment && (
                  <div className="mt-3 rounded-xl bg-graphite p-3 text-sm">
                    <p className="text-xs font-semibold">@{r.comment.author?.handle}</p>
                    <p className="mt-1 whitespace-pre-wrap">{r.comment.body}</p>
                    <Link href={`/watch/${r.comment.video_id}`} target="_blank" className="mt-2 inline-block text-xs font-semibold underline">{tr("Open video")}</Link>
                  </div>
                )}
                {!r.video && !r.comment && <p className="mt-3 text-sm text-fog">{tr("The reported item was already deleted.")}</p>}
                {status === "open" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.video && !r.video.removed_at && (
                      <button disabled={!!busy} onClick={() => act(r, "remove_video")} className={cn(btn, "bg-danger text-white")}>
                        {busy === r.id + "remove_video" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}{tr("Remove video")}
                      </button>
                    )}
                    {r.comment && (
                      <button disabled={!!busy} onClick={() => act(r, "delete_comment")} className={cn(btn, "bg-danger text-white")}>
                        <MessageSquare className="h-4 w-4" />{tr("Delete comment")}
                      </button>
                    )}
                    {ownerId && (
                      <button disabled={!!busy} onClick={() => { if (confirm(tr("Ban this account? They won't be able to upload or comment."))) act(r, "ban_user", ownerId); }} className={cn(btn, "bg-graphite")}>
                        <Ban className="h-4 w-4" />{tr("Ban account")}
                      </button>
                    )}
                    <button disabled={!!busy} onClick={() => act(r, "dismiss")} className={cn(btn, "bg-graphite")}>
                      <X className="h-4 w-4" />{tr("Dismiss")}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Creators() {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [list, setList] = useState<ChannelRow[] | null>(null);
  const load = useCallback((query: string) => {
    authedFetch(`/api/admin/channels?q=${encodeURIComponent(query)}`, { cache: "no-store" }).then((r) => r.json()).then((j) => setList(j.channels ?? [])).catch(() => setList([]));
  }, []);
  useEffect(() => {
    const t = setTimeout(() => load(q), 250);
    return () => clearTimeout(t);
  }, [q, load]);

  async function update(c: ChannelRow, body: { verified?: boolean; banned?: boolean }) {
    const res = await authedFetch(`/api/admin/channels/${c.id}`, { method: "POST", body: JSON.stringify(body) });
    if (!res.ok) return toast(tr("That didn't work. Try again."), { tone: "error" });
    setList((xs) => xs?.map((x) => (x.id === c.id ? { ...x, ...body } : x)) ?? null);
  }

  return (
    <div>
      <label className="flex h-11 items-center gap-2 rounded-full bg-charcoal px-4 ring-1 ring-steel">
        <Search className="h-4 w-4 text-fog" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search creators by name or @handle")} className="flex-1 bg-transparent text-sm outline-none" />
      </label>
      {!list ? (
        <Skeleton className="mt-4 h-32 w-full" />
      ) : list.length === 0 ? (
        <p className="mt-6 text-sm text-fog">{tr("No creators found.")}</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {list.map((c) => (
            <li key={c.id} className={cn(card, "flex flex-wrap items-center gap-3")}>
              <Avatar name={c.name} src={c.avatar_url ?? undefined} size={40} />
              <Link href={`/channel/${c.handle}`} target="_blank" className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 font-semibold">{c.name}{c.verified && <BadgeCheck className="h-4 w-4" />}{c.banned && <span className="rounded-full bg-danger/10 px-2 text-xs text-danger">{tr("Banned")}</span>}</span>
                <span className="text-sm text-fog">@{c.handle} · {formatCount(c.subscriber_count)} {tr("subscribers")}</span>
              </Link>
              <button onClick={() => update(c, { verified: !c.verified })} className={cn(btn, c.verified ? "bg-graphite" : "bg-volt text-volt-ink")}>
                <BadgeCheck className="h-4 w-4" />{c.verified ? tr("Remove verification") : tr("Verify")}
              </button>
              <button onClick={() => { if (c.banned || confirm(tr("Ban this account? They won't be able to upload or comment."))) update(c, { banned: !c.banned }); }} className={cn(btn, "bg-graphite")}>
                <Ban className="h-4 w-4" />{c.banned ? tr("Unban") : tr("Ban")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
