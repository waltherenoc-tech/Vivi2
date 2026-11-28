"use client";


import { tr } from "@/lib/i18n";
import { LivePanel } from "../live/LivePanel";
import { EarningsPanel } from "../money/EarningsPanel";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, Eye, Film, Loader2, MessageSquare, Pencil, RefreshCw, Settings, ThumbsUp, Trash2, Upload, Users, Wallet, Radio } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { useSession } from "@/lib/store/session";
import { authedFetch, thumbFor, type ChannelRow, type VideoRow } from "@/lib/services/remote";
import { removeVideo } from "@/lib/data/registry";
import { CATEGORIES } from "@/lib/types";
import { cn, formatCount, formatDate, formatDuration } from "@/lib/format";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { ConfirmDialog, Dialog } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";

type Tab = "overview" | "content" | "live" | "earnings" | "settings";
const field = "w-full rounded-xl border border-steel bg-ink px-3.5 text-[15px] placeholder:text-mist focus:border-volt/70 focus:outline-none";

const STATUS: Record<VideoRow["status"], { label: string; cls: string }> = {
  ready: { label: "Live", cls: "bg-volt/15 text-volt" },
  processing: { label: "Processing", cls: "bg-graphite text-fog" },
  uploading: { label: "Uploading", cls: "bg-graphite text-fog" },
  draft: { label: "Draft", cls: "bg-graphite text-fog" },
  errored: { label: "Failed", cls: "bg-danger/15 text-danger" },
};

export function Studio() {
  const { user, mode, ready } = useSession();
  const toast = useToast();
  const sb = mode === "supabase" ? getSupabase() : null;
  const [tab, setTab] = useState<Tab>(() => (typeof window !== "undefined" && (["earnings", "live"] as const).find((t) => t === new URLSearchParams(window.location.search).get("tab")) || "overview"));
  const [channel, setChannel] = useState<ChannelRow | null>(null);
  const [videos, setVideos] = useState<VideoRow[] | null>(null);
  const [daily, setDaily] = useState<{ day: string; views: number; watch_sec: number }[]>([]);
  const [editing, setEditing] = useState<VideoRow | null>(null);
  const [deleting, setDeleting] = useState<VideoRow | null>(null);

  const load = useCallback(async () => {
    if (!sb || !user) return;
    const { data: ch } = await sb.from("channels").select("*").eq("owner_id", user.id).maybeSingle();
    setChannel(ch as ChannelRow | null);
    if (!ch) return setVideos([]);
    const { data: vids } = await sb.from("videos").select("*, video_tags(tag)").eq("channel_id", ch.id).order("created_at", { ascending: false });
    const list = (vids ?? []) as VideoRow[];
    setVideos(list);
    if (list.length) {
      const since = new Date(Date.now() - 27 * 86_400_000).toISOString().slice(0, 10);
      const { data: st } = await sb.from("video_stats_daily").select("day, views, watch_sec").in("video_id", list.map((v) => v.id)).gte("day", since);
      setDaily((st ?? []) as { day: string; views: number; watch_sec: number }[]);
    }
  }, [sb, user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount / user change
    load();
  }, [load]);

  const totals = useMemo(() => {
    const v = videos ?? [];
    const views = v.reduce((n, x) => n + Number(x.view_count), 0);
    const likes = v.reduce((n, x) => n + x.like_count, 0);
    const comments = v.reduce((n, x) => n + x.comment_count, 0);
    const watchSec = daily.reduce((n, d) => n + Number(d.watch_sec), 0);
    return { views, likes, comments, watchSec, engagement: views ? ((likes + comments) / views) * 100 : 0 };
  }, [videos, daily]);

  const [now] = useState(() => Date.now());
  const series = useMemo(() => {
    const days = Array.from({ length: 28 }, (_, i) => new Date(now - (27 - i) * 86_400_000).toISOString().slice(0, 10));
    const by = new Map<string, number>();
    for (const d of daily) by.set(d.day, (by.get(d.day) ?? 0) + d.views);
    return days.map((d) => ({ day: d, views: by.get(d) ?? 0 }));
  }, [daily, now]);

  if (!ready) return <div className="p-6"><Skeleton className="h-40 w-full" /></div>;
  if (!sb)
    return <EmptyState icon={BarChart3} title={tr("Vivi2 Studio needs accounts")} body={tr("Studio turns on when Supabase is connected. Add the keys to the environment, then sign in.")} />;
  if (!user)
    return <EmptyState icon={BarChart3} title={tr("Sign in to open Vivi2 Studio")} body={tr("Manage your videos, see how they perform and customize your channel.")} action={<Link href="/sign-in?next=/studio" className="inline-flex h-10 items-center rounded-full bg-volt px-5 text-sm font-semibold text-volt-ink">{tr("Sign in")}</Link>} />;

  async function checkStatus(v: VideoRow) {
    const r = await authedFetch(`/api/uploads/${v.id}`).then((x) => x.json()).catch(() => null);
    if (r?.stage === "ready") toast(tr("Video is live"));
    else if (r?.stage === "errored") toast(tr("Processing failed"), { tone: "error" });
    else toast(tr("Still processing"), { tone: "info" });
    load();
  }

  async function setVisibility(v: VideoRow, visibility: VideoRow["visibility"]) {
    const { error } = await sb!.from("videos").update({ visibility }).eq("id", v.id);
    if (error) return toast(tr("Couldn't change visibility"), { tone: "error" });
    setVideos((xs) => xs?.map((x) => (x.id === v.id ? { ...x, visibility } : x)) ?? null);
    toast(tr("Visibility set to {v}", { v: tr(visibility === "public" ? "Public" : visibility === "unlisted" ? "Unlisted" : "Private") }));
  }

  async function remove(v: VideoRow) {
    const res = await authedFetch(`/api/videos/${v.id}`, { method: "DELETE" });
    if (!res.ok) return toast(tr("Couldn't delete the video. Try again."), { tone: "error" });
    removeVideo(v.id);
    setVideos((xs) => xs?.filter((x) => x.id !== v.id) ?? null);
    toast(tr("Video deleted"));
  }

  const tabs: [Tab, string, typeof BarChart3][] = [["overview", tr("Overview"), BarChart3], ["content", tr("Content"), Film], ["live", tr("Live"), Radio], ["earnings", tr("Earnings"), Wallet], ["settings", tr("Customization"), Settings]];

  return (
    <div className="mx-auto max-w-[1300px] px-4 py-6 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={channel?.name ?? user.name} src={channel?.avatar_url ?? undefined} size={56} />
          <div>
            <p className="text-xs text-fog">{tr("Vivi2 Studio")}</p>
            <h1 className="font-display text-[28px] font-extrabold leading-tight tracking-[-0.03em]">{channel?.name ?? user.name}</h1>
            {channel && <Link href={`/channel/${channel.handle}`} className="text-sm text-fog hover:text-paper">@{channel.handle}</Link>}
          </div>
        </div>
        <Link href="/upload" className="inline-flex h-10 items-center gap-2 rounded-full bg-volt px-5 text-sm font-semibold text-volt-ink"><Upload className="h-4 w-4" />{tr("Upload video")}</Link>
      </header>

      <div role="tablist" className="no-scrollbar mb-6 flex gap-6 overflow-x-auto border-b border-steel">
        {tabs.map(([k, l, I]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("relative flex h-12 shrink-0 items-center gap-2 text-[15px] font-semibold", tab === k ? "text-paper" : "text-fog hover:text-paper")}>
            <I className="h-4 w-4" />{l}
            {tab === k && <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-volt" />}
          </button>
        ))}
      </div>

      {tab === "earnings" ? (
        <EarningsPanel />
      ) : tab === "live" ? (
        <LivePanel />
      ) : videos === null ? (
        <div className="space-y-3">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
      ) : tab === "overview" ? (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[
              ["Subscribers", formatCount(channel?.subscriber_count ?? 0), Users],
              ["Views", formatCount(totals.views), Eye],
              ["Watch time (28 days)", `${(totals.watchSec / 3600).toFixed(1)} h`, BarChart3],
              ["Likes", formatCount(totals.likes), ThumbsUp],
              ["Engagement", `${totals.engagement.toFixed(1)}%`, MessageSquare],
            ].map(([label, value, I]) => {
              const Icon = I as typeof Eye;
              return (
                <div key={label as string} className="rounded-2xl border border-steel bg-charcoal p-4">
                  <p className="flex items-center gap-2 text-xs text-fog"><Icon className="h-3.5 w-3.5" />{tr(label as string)}</p>
                  <p className="mt-2 font-display text-[28px] font-extrabold tabular-nums leading-none">{value as string}</p>
                </div>
              );
            })}
          </div>

          <section className="rounded-2xl border border-steel bg-charcoal p-5">
            <div className="mb-4 flex items-end justify-between">
              <h2 className="font-display text-lg font-bold">{tr("Views, last 28 days")}</h2>
              <p className="text-xs text-fog">{series.reduce((n, d) => n + d.views, 0).toLocaleString("en-US")} {tr("views")}</p>
            </div>
            <div className="flex h-40 items-end gap-[3px]" role="img" aria-label={tr("Daily views over the last 28 days")}>
              {series.map((d) => {
                const max = Math.max(1, ...series.map((x) => x.views));
                return <div key={d.day} title={`${d.day}: ${d.views} views`} className="flex-1 rounded-t bg-volt/80 hover:bg-volt" style={{ height: `${Math.max(2, (d.views / max) * 100)}%`, opacity: d.views ? 1 : 0.25 }} />;
              })}
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-mist"><span>{formatDate(series[0].day)}</span><span>{tr("Today")}</span></div>
          </section>

          <section>
            <h2 className="mb-3 font-display text-lg font-bold">{tr("Top content")}</h2>
            {videos.filter((v) => v.status === "ready").length === 0 ? (
              <p className="rounded-xl border border-dashed border-steel px-4 py-6 text-sm text-fog">{tr("Your published videos and how they perform show up here.")}</p>
            ) : (
              <ol className="space-y-2">
                {[...videos].filter((v) => v.status === "ready").sort((a, b) => Number(b.view_count) - Number(a.view_count)).slice(0, 5).map((v, i) => (
                  <li key={v.id}>
                    <Link href={`/watch/${v.id}`} className="flex items-center gap-4 rounded-xl p-2 hover:bg-charcoal">
                      <span className="w-6 text-right font-display text-xl font-extrabold text-mist">{i + 1}</span>
                      <Thumb v={v} />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{v.title}</span>
                      <span className="text-sm tabular-nums text-fog">{formatCount(Number(v.view_count))} {tr("views")}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      ) : tab === "content" ? (
        videos.length === 0 ? (
          <EmptyState icon={Film} title={tr("No videos yet")} body={tr("Upload your first video. It'll appear here while it processes and after it goes live.")} action={<Link href="/upload" className="inline-flex h-10 items-center rounded-full bg-volt px-5 text-sm font-semibold text-volt-ink">{tr("Upload video")}</Link>} />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-steel">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-charcoal text-left text-xs text-fog">
                <tr><th className="px-4 py-3 font-medium">{tr("Video")}</th><th className="px-3 font-medium">{tr("Status")}</th><th className="px-3 font-medium">{tr("Visibility")}</th><th className="px-3 text-right font-medium">{tr("Views")}</th><th className="px-3 text-right font-medium">{tr("Likes")}</th><th className="px-3 text-right font-medium">{tr("Comments")}</th><th className="px-3 font-medium">{tr("Date")}</th><th className="px-3" /></tr>
              </thead>
              <tbody>
                {videos.map((v) => (
                  <tr key={v.id} className="border-t border-steel align-middle">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Thumb v={v} />
                        <div className="min-w-0">
                          <p className="line-clamp-2 font-semibold">{v.title}</p>
                          <p className="text-xs text-mist">{v.is_short ? tr("Short") : CATEGORIES[(v.category_id ?? 5) - 1]}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3">{v.removed_at ? <span className="rounded-full bg-danger/10 px-2.5 py-1 text-xs font-semibold text-danger" title={tr("This video broke the community guidelines and isn't shown to anyone.")}>{tr("Removed")}</span> : <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", STATUS[v.status].cls)}>{tr(STATUS[v.status].label)}</span>}</td>
                    <td className="px-3">
                      <select aria-label={tr("Visibility")} value={v.visibility} onChange={(e) => setVisibility(v, e.target.value as VideoRow["visibility"])} className="h-8 rounded-lg border border-steel bg-ink px-2 text-sm">
                        <option value="public">{tr("Public")}</option><option value="unlisted">{tr("Unlisted")}</option><option value="private">{tr("Private")}</option>
                      </select>
                    </td>
                    <td className="px-3 text-right tabular-nums">{formatCount(Number(v.view_count))}</td>
                    <td className="px-3 text-right tabular-nums">{formatCount(v.like_count)}</td>
                    <td className="px-3 text-right tabular-nums">{formatCount(v.comment_count)}</td>
                    <td className="whitespace-nowrap px-3 text-fog">{formatDate(v.published_at ?? v.created_at)}</td>
                    <td className="px-3">
                      <div className="flex justify-end gap-1">
                        {(v.status === "uploading" || v.status === "processing") && (
                          <button onClick={() => checkStatus(v)} aria-label={tr("Check processing status")} title={tr("Check status")} className="grid h-8 w-8 place-items-center rounded-full text-fog hover:bg-graphite hover:text-paper"><RefreshCw className="h-4 w-4" /></button>
                        )}
                        <button onClick={() => setEditing(v)} aria-label={`Edit ${v.title}`} title={tr("Edit details")} className="grid h-8 w-8 place-items-center rounded-full text-fog hover:bg-graphite hover:text-paper"><Pencil className="h-4 w-4" /></button>
                        <button onClick={() => setDeleting(v)} aria-label={`Delete ${v.title}`} title={tr("Delete")} className="grid h-8 w-8 place-items-center rounded-full text-fog hover:bg-graphite hover:text-danger"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        channel && <ChannelSettings channel={channel} onSaved={load} />
      )}

      {editing && <EditVideo video={editing} onClose={() => setEditing(null)} onSaved={(patch) => { setVideos((xs) => xs?.map((x) => (x.id === editing.id ? { ...x, ...patch } : x)) ?? null); setEditing(null); toast(tr("Changes saved")); }} />}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove(deleting)}
        title={tr("Delete video?")}
        body={`"${deleting?.title ?? ""}" will be removed from Vivi2 and from the video host, with its likes and comments. This can't be undone.`}
        confirmLabel="Delete video"
      />
    </div>
  );
}

function Thumb({ v }: { v: VideoRow }) {
  const src = thumbFor(v);
  return (
    <span className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-graphite">
      {src ? <Image src={src} alt="" fill sizes="112px" className="object-cover" /> : <span className="grid h-full place-items-center"><Loader2 className="h-4 w-4 animate-spin text-mist" /></span>}
      {v.duration_sec ? <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-[10px] font-semibold text-white">{formatDuration(v.duration_sec)}</span> : null}
    </span>
  );
}

function EditVideo({ video, onClose, onSaved }: { video: VideoRow; onClose: () => void; onSaved: (patch: Partial<VideoRow>) => void }) {
  const [title, setTitle] = useState(video.title);
  const [description, setDescription] = useState(video.description);
  const [categoryId, setCategoryId] = useState(video.category_id ?? 5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!title.trim()) return setError(tr("Add a title."));
    setBusy(true);
    const patch = { title: title.trim().slice(0, 100), description: description.slice(0, 5000), category_id: categoryId };
    const { error } = await getSupabase()!.from("videos").update(patch).eq("id", video.id);
    setBusy(false);
    if (error) return setError(tr("Couldn't save. Try again."));
    onSaved(patch);
  }
  return (
    <Dialog open onClose={onClose} title={tr("Edit video details")} footer={<><Button variant="ghost" onClick={onClose}>{tr("Cancel")}</Button><Button variant="primary" onClick={save} disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{tr("Save changes")}</Button></>}>
      <div className="space-y-4">
        <label className="block text-sm font-medium">{tr("Title")}<input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} className={cn(field, "mt-1.5 h-10")} /></label>
        <label className="block text-sm font-medium">{tr("Description")}<textarea value={description} maxLength={5000} rows={5} onChange={(e) => setDescription(e.target.value)} className={cn(field, "mt-1.5 py-2")} /></label>
        <label className="block text-sm font-medium">{tr("Category")}
          <select value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))} className={cn(field, "mt-1.5 h-10")}>{CATEGORIES.map((c, i) => <option key={c} value={i + 1}>{c}</option>)}</select>
        </label>
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
    </Dialog>
  );
}

function ChannelSettings({ channel, onSaved }: { channel: ChannelRow; onSaved: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [name, setName] = useState(channel.name);
  const [description, setDescription] = useState(channel.description);
  const [links, setLinks] = useState((channel.links ?? []).map((l) => `${l.label} | ${l.url}`).join("\n"));
  const [busy, setBusy] = useState(false);

  async function uploadImage(file: File, kind: "avatar" | "banner") {
    const sb = getSupabase();
    if (!sb || !user) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return toast(tr("Use a JPG, PNG or WebP image"), { tone: "error" });
    if (file.size > 5 * 1024 * 1024) return toast(tr("Images can be up to 5 MB"), { tone: "error" });
    const path = `${user.id}/${kind}-${Date.now()}.${file.type.split("/")[1].replace("jpeg", "jpg")}`;
    const { error } = await sb.storage.from("images").upload(path, file, { contentType: file.type });
    if (error) return toast(tr("Upload failed. Try again."), { tone: "error" });
    const url = sb.storage.from("images").getPublicUrl(path).data.publicUrl;
    await sb.from("channels").update(kind === "avatar" ? { avatar_url: url } : { banner_url: url }).eq("id", channel.id);
    if (kind === "avatar") await sb.from("profiles").update({ avatar_url: url }).eq("id", user.id);
    toast(kind === "avatar" ? tr("Profile picture updated") : tr("Banner updated"));
    onSaved();
  }

  async function save() {
    const sb = getSupabase();
    if (!sb || !user) return;
    if (!name.trim()) return toast(tr("Add a channel name"), { tone: "error" });
    const parsed = links.split("\n").map((l) => l.split("|").map((x) => x.trim())).filter(([l, u]) => l && /^https?:\/\//.test(u ?? "")).slice(0, 5).map(([label, url]) => ({ label: label.slice(0, 30), url: url.slice(0, 200) }));
    setBusy(true);
    const { error } = await sb.from("channels").update({ name: name.trim().slice(0, 60), description: description.slice(0, 1000), links: parsed }).eq("id", channel.id);
    await sb.from("profiles").update({ name: name.trim().slice(0, 60) }).eq("id", user.id);
    setBusy(false);
    if (error) return toast(tr("Couldn't save. Try again."), { tone: "error" });
    toast(tr("Channel updated"));
    onSaved();
  }

  return (
    <div className="grid max-w-4xl gap-8 lg:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        <label className="block text-sm font-medium">{tr("Channel name")}<input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className={cn(field, "mt-1.5 h-11")} /></label>
        <label className="block text-sm font-medium">{tr("Description")}<textarea value={description} maxLength={1000} rows={5} onChange={(e) => setDescription(e.target.value)} className={cn(field, "mt-1.5 py-3")} placeholder={tr("Tell viewers what your channel is about")} /></label>
        <label className="block text-sm font-medium">{tr("Links")}
          <textarea value={links} rows={3} onChange={(e) => setLinks(e.target.value)} className={cn(field, "mt-1.5 py-3 font-mono text-sm")} placeholder={tr("Instagram | https://instagram.com/you\nWebsite | https://yoursite.com")} />
          <span className="mt-1 block text-xs font-normal text-mist">{tr("One per line: label | URL. Up to 5.")}</span>
        </label>
        <Button variant="primary" onClick={save} disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{tr("Save changes")}</Button>
      </div>
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-medium">{tr("Profile picture")}</p>
          <div className="flex items-center gap-4">
            <Avatar name={channel.name} src={channel.avatar_url ?? undefined} size={72} />
            <label className="cursor-pointer rounded-full border border-steel px-4 py-2 text-sm font-semibold hover:bg-graphite">{tr("Change")}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && uploadImage(e.target.files[0], "avatar")} /></label>
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">{tr("Banner")}</p>
          <div className="relative aspect-[4/1] overflow-hidden rounded-xl bg-graphite">
            {channel.banner_url && <Image src={channel.banner_url} alt="" fill sizes="320px" className="object-cover" />}
          </div>
          <label className="mt-2 inline-block cursor-pointer rounded-full border border-steel px-4 py-2 text-sm font-semibold hover:bg-graphite">{tr("Upload banner")}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && uploadImage(e.target.files[0], "banner")} /></label>
          <p className="mt-1 text-xs text-mist">{tr("2048 × 512 recommended, up to 5 MB.")}</p>
        </div>
      </div>
    </div>
  );
}
