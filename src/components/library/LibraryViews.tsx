"use client";


import { tr } from "@/lib/i18n";
import { LangToggle } from "../ui/LangToggle";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowDownToLine, ChevronRight, Clock, History, ListVideo, Plus, ThumbsUp, Trash2, Users, X } from "lucide-react";
import type { Video } from "@/lib/types";
import { catalog } from "@/lib/services/catalog";
import { useCatalogVersion } from "@/lib/data/useCatalogVersion";
import { useLibrary } from "@/lib/store/library";
import { CreatorCard } from "../channel/CreatorCard";
import { Rail, SectionHeader } from "../home/Rail";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { ConfirmDialog, Dialog } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";
import { VideoCard, VideoGrid, VideoRow } from "../video/VideoCard";
import { PageHeader } from "./PageHeader";

const lookup = (ids: string[]) => ids.map((id) => catalog.getVideo(id)).filter(Boolean) as Video[];
const ExploreBtn = () => <Link href="/" className="inline-flex h-10 items-center rounded-full bg-volt px-5 text-sm font-semibold text-volt-ink">{tr("Find something to watch")}</Link>;

function Loading() {
  return <div className="space-y-5">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-36 w-full max-w-3xl" />)}</div>;
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label={tr(label)} title={tr(label)} className="-mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-fog hover:bg-graphite hover:text-paper">
      <X className="h-[18px] w-[18px]" />
    </button>
  );
}

const DEVICE_NOTE = "Saved on this device until you sign in with an account";

export function HistoryView() {
  useCatalogVersion();
  const { history, removeHistory, clearHistory, hydrated } = useLibrary();
  const [confirm, setConfirm] = useState(false);
  const [now] = useState(() => Date.now());
  const toast = useToast();
  const groups: [string, typeof history][] = [];
  const day = 86_400_000;
  for (const h of history) {
    const label = now - h.at < day ? "Today" : now - h.at < 7 * day ? "This week" : "Earlier";
    const g = groups.find(([l]) => l === label);
    if (g) g[1].push(h);
    else groups.push([label, [h]]);
  }
  return (
    <div className="mx-auto max-w-[1000px] px-4 py-6 sm:px-6">
      <PageHeader
        title={tr("History")}
        note={DEVICE_NOTE}
        action={history.length > 0 && <Button variant="secondary" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" />{tr("Clear all history")}</Button>}
      />
      {!hydrated ? <Loading /> : history.length === 0 ? (
        <EmptyState icon={History} title={tr("Nothing watched yet")} body={tr("Videos you watch show up here so you can find them again. History also shapes your recommendations.")} action={<ExploreBtn />} />
      ) : (
        <div className="space-y-8">
          {groups.map(([label, items]) => (
            <section key={label}>
              <h2 className="mb-4 font-display text-lg font-bold">{tr(label)}</h2>
              <div className="space-y-5">
                {items.map((h) => {
                  const v = catalog.getVideo(h.videoId);
                  return v ? <VideoRow key={h.videoId} video={v} actions={<RemoveButton label={tr("Remove from history")} onClick={() => removeHistory(h.videoId)} />} /> : null;
                })}
              </div>
            </section>
          ))}
        </div>
      )}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => { clearHistory(); toast(tr("History cleared")); }} title={tr("Clear watch history?")} body={tr("This removes every video from your history on this device and resets your recommendations. It can't be undone.")} confirmLabel="Clear history" />
    </div>
  );
}

export function ListView({ kind }: { kind: "later" | "liked" }) {
  useCatalogVersion();
  const lib = useLibrary();
  const ids = kind === "later" ? lib.watchLater : lib.liked.filter((id) => catalog.getVideo(id));
  const vids = lookup(ids);
  const conf = kind === "later"
    ? { title: tr("Watch Later"), icon: Clock, empty: tr("Save videos for later"), body: tr("Use the menu on any video or the Watch later button on the watch page."), remove: (id: string) => lib.removeWatchLater(id), removeLabel: "Remove from Watch Later" }
    : { title: tr("Liked Videos"), icon: ThumbsUp, empty: tr("No liked videos yet"), body: tr("Tap the thumbs up on videos you enjoy. They'll be collected here."), remove: (id: string) => lib.toggleLike(id), removeLabel: "Remove like" };
  return (
    <div className="mx-auto max-w-[1000px] px-4 py-6 sm:px-6">
      <PageHeader title={conf.title} note={lib.hydrated && vids.length ? `${vids.length === 1 ? tr("1 video") : tr("{n} videos", { n: vids.length })}. ${tr(DEVICE_NOTE)}` : DEVICE_NOTE} />
      {!lib.hydrated ? <Loading /> : vids.length === 0 ? (
        <EmptyState icon={conf.icon} title={conf.empty} body={conf.body} action={<ExploreBtn />} />
      ) : (
        <div className="space-y-5">
          {vids.map((v) => <VideoRow key={v.id} video={v} actions={<RemoveButton label={conf.removeLabel} onClick={() => conf.remove(v.id)} />} />)}
        </div>
      )}
    </div>
  );
}

export function SubscriptionsView() {
  useCatalogVersion();
  const { subscriptions, hydrated } = useLibrary();
  const subbed = subscriptions.map((id) => catalog.getCreator(id)!).filter(Boolean);
  const feed = catalog.allVideos().filter((v) => subscriptions.includes(v.creatorId)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const suggestions = [...catalog.listCreators()].filter((c) => !subscriptions.includes(c.id)).sort((a, b) => b.subscribers - a.subscribers);
  return (
    <div className="mx-auto max-w-[1800px] px-4 py-6 sm:px-6">
      <PageHeader title={tr("Subscriptions")} note={hydrated && subbed.length ? subbed.length === 1 ? tr("Latest from 1 channel") : tr("Latest from {n} channels", { n: subbed.length }) : undefined} />
      {!hydrated ? <Loading /> : subbed.length === 0 ? (
        <>
          <EmptyState icon={Users} title={tr("Follow creators you like")} body={tr("Subscribe to channels and their newest uploads land here, in order, with nothing in between.")} />
          <SectionHeader title={tr("Popular creators")} />
          <Rail label={tr("Popular creators")}>{suggestions.map((c) => <CreatorCard key={c.id} creator={c} />)}</Rail>
        </>
      ) : (
        <div className="space-y-10">
          <div className="no-scrollbar -mx-4 flex gap-5 overflow-x-auto px-4 sm:-mx-6 sm:px-6">
            {subbed.map((c) => (
              <Link key={c.id} href={`/channel/${c.handle}`} className="flex w-20 shrink-0 flex-col items-center gap-2 rounded-lg text-center">
                <Avatar name={c.name} src={c.avatarUrl || undefined} size={64} />
                <span className="line-clamp-1 text-xs text-fog">{c.name}</span>
              </Link>
            ))}
          </div>
          <VideoGrid>{feed.map((v) => <VideoCard key={v.id} video={v} />)}</VideoGrid>
          {suggestions.length > 0 && (
            <section>
              <SectionHeader title={tr("More creators to follow")} />
              <Rail label={tr("Suggested creators")}>{suggestions.slice(0, 8).map((c) => <CreatorCard key={c.id} creator={c} />)}</Rail>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function Shelf({ title, href, icon: Icon, ids, empty }: { title: string; href: string; icon: typeof Clock; ids: string[]; empty: string }) {
  const vids = lookup(ids).slice(0, 4);
  return (
    <section>
      <SectionHeader
        title={title}
        note={`${ids.length} ${ids.length === 1 ? "video" : "videos"}`}
        action={ids.length > 0 && <Link href={href} className="rounded-full px-3 py-1.5 text-sm font-semibold text-volt hover:bg-graphite">{tr("See all")}</Link>}
      />
      {vids.length ? <VideoGrid>{vids.map((v) => <VideoCard key={v.id} video={v} />)}</VideoGrid> : (
        <p className="flex items-center gap-3 rounded-xl border border-dashed border-steel px-4 py-5 text-sm text-fog"><Icon className="h-5 w-5 text-mist" />{tr(empty)}</p>
      )}
    </section>
  );
}

export function LibraryView() {
  useCatalogVersion();
  const lib = useLibrary();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [toDelete, setToDelete] = useState<string | null>(null);
  if (!lib.hydrated) return <div className="px-6 py-6"><Loading /></div>;
  return (
    <div className="mx-auto max-w-[1800px] space-y-12 px-4 py-6 sm:px-6">
      <PageHeader title={tr("My Library")} note={DEVICE_NOTE} />
      <LangToggle className="mb-5" />
      <Link href="/downloads" className="flex items-center gap-3 rounded-2xl bg-charcoal px-4 py-3.5 hover:bg-graphite">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-volt text-volt-ink"><ArrowDownToLine className="h-5 w-5" /></span>
        <span className="flex-1"><span className="block font-semibold">{tr("Downloads")}</span><span className="block text-[13px] text-fog">{tr("Watch without internet")}</span></span>
        <ChevronRight className="h-5 w-5 text-fog" />
      </Link>
      <Shelf title={tr("History")} href="/history" icon={History} ids={lib.history.map((h) => h.videoId)} empty="Videos you watch will appear here." />
      <Shelf title={tr("Watch Later")} href="/watch-later" icon={Clock} ids={lib.watchLater} empty="Nothing saved for later yet." />
      <Shelf title={tr("Liked Videos")} href="/liked" icon={ThumbsUp} ids={lib.liked.filter((id) => catalog.getVideo(id))} empty="Videos you like will appear here." />

      <section>
        <SectionHeader title={tr("Playlists")} note={`${lib.playlists.length} ${lib.playlists.length === 1 ? "playlist" : "playlists"}`} action={<Button size="sm" onClick={() => setCreating(true)}><Plus className="h-4 w-4" />{tr("New playlist")}</Button>} />
        {lib.playlists.length === 0 ? (
          <p className="flex items-center gap-3 rounded-xl border border-dashed border-steel px-4 py-5 text-sm text-fog"><ListVideo className="h-5 w-5 text-mist" />{tr("Create a playlist, or use Save on any video to add it to one.")}</p>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {lib.playlists.map((p) => {
              const first = p.videoIds[0] ? catalog.getVideo(p.videoIds[0]) : undefined;
              return (
                <div key={p.id} className="group">
                  <Link href={first ? `/watch/${first.id}` : "/"} className="relative block aspect-video overflow-hidden rounded-[var(--radius-thumb)] bg-charcoal">
                    {first && <Image src={first.thumbnailUrl} alt="" fill sizes="320px" className="object-cover" />}
                    <span className="absolute inset-y-0 right-0 flex w-2/5 flex-col items-center justify-center gap-1 bg-black/75 text-sm font-semibold text-white backdrop-blur">
                      <ListVideo className="h-5 w-5" />{p.videoIds.length} {p.videoIds.length === 1 ? "video" : "videos"}
                    </span>
                  </Link>
                  <div className="mt-2.5 flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{p.name}</p>
                      <p className="text-[13px] text-fog">{first ? tr("Play all") : tr("Empty playlist. Add videos with Save.")}</p>
                    </div>
                    <button onClick={() => setToDelete(p.id)} aria-label={`Delete ${p.name}`} className="grid h-8 w-8 place-items-center rounded-full text-fog hover:bg-graphite hover:text-danger"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Dialog open={creating} onClose={() => setCreating(false)} title={tr("New playlist")}
        footer={<><Button variant="ghost" onClick={() => setCreating(false)}>{tr("Cancel")}</Button><Button variant="primary" disabled={!name.trim()} onClick={() => { lib.createPlaylist(name); toast(`Created ${name.trim()}`); setName(""); setCreating(false); }}>{tr("Create")}</Button></>}
      >
        <label htmlFor="pl-name" className="text-xs font-medium text-fog">{tr("Name")}</label>
        <input id="pl-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-steel bg-ink px-3 text-sm focus:border-volt/70 focus:outline-none" placeholder={tr("Weekend watchlist")} />
      </Dialog>
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => { const p = lib.playlists.find((x) => x.id === toDelete); lib.deletePlaylist(toDelete!); toast(`Deleted ${p?.name ?? "playlist"}`); }}
        title={tr("Delete playlist?")}
        body={tr("The playlist will be removed. The videos in it stay on Vivi2.")}
        confirmLabel="Delete playlist"
      />
    </div>
  );
}
