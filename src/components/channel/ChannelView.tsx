"use client";


import { tr } from "@/lib/i18n";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ExternalLink, ListVideo, MapPin, CalendarDays, Eye, Share2 } from "lucide-react";
import type { Creator } from "@/lib/types";
import { catalog } from "@/lib/services/catalog";
import { useCatalogVersion } from "@/lib/data/useCatalogVersion";
import { shareLink } from "@/lib/share";
import { cn, formatCount, formatDate } from "@/lib/format";
import { ShortCard } from "../shorts/ShortCard";
import { Avatar } from "../ui/Avatar";
import { EmptyState } from "../ui/EmptyState";
import { useToast } from "../ui/Toast";
import { VerifiedBadge } from "../ui/VerifiedBadge";
import { VideoCard, VideoGrid } from "../video/VideoCard";
import { SubscribeButton } from "./SubscribeButton";
import { LiveNowButton } from "../live/LiveNow";
import { SupportButtons } from "../money/SupportButtons";
import { MembersShelf } from "../money/MembersShelf";
import { CommunityTab } from "../community/CommunityTab";

const TABS = ["Videos", "Shorts", "Community", "Playlists", "About"] as const;
type Tab = (typeof TABS)[number];

export function ChannelView({ creator }: { creator: Creator }) {
  useCatalogVersion();
  const [tab, setTab] = useState<Tab>(() => (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("tab") === "community" ? "Community" : "Videos"));
  const [sort, setSort] = useState<"latest" | "popular" | "oldest">("latest");
  const toast = useToast();
  const vids = catalog.videosByCreator(creator.id);
  const shorts = catalog.shortsByCreator(creator.id);
  const playlists = catalog.creatorPlaylists(creator.id);
  const totalViews = vids.reduce((n, v) => n + v.views, 0);
  const sorted = [...vids].sort((a, b) =>
    sort === "popular" ? b.views - a.views : sort === "oldest" ? a.publishedAt.localeCompare(b.publishedAt) : b.publishedAt.localeCompare(a.publishedAt),
  );

  return (
    <div className="mx-auto max-w-[1500px] px-4 pt-3 sm:px-6">
      <div className="relative aspect-[4/1] min-h-[96px] overflow-hidden rounded-2xl bg-charcoal sm:aspect-[6/1]">
        {creator.bannerUrl ? <Image src={creator.bannerUrl} alt="" fill priority sizes="100vw" className="object-cover" /> : <div className="h-full w-full bg-gradient-to-br from-graphite via-charcoal to-ink" />}
      </div>

      <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
        <Avatar name={creator.name} src={creator.avatarUrl || undefined} size={112} className="hidden ring-4 ring-ink sm:inline-flex" />
        <div className="flex items-center gap-4 sm:block">
          <Avatar name={creator.name} src={creator.avatarUrl || undefined} size={72} className="sm:hidden" />
          <div>
            <h1 className="flex items-center gap-2 font-display text-[28px] font-extrabold leading-tight tracking-[-0.03em] sm:text-4xl">
              {creator.name}
              {creator.verified && <VerifiedBadge className="h-5 w-5" />}
            </h1>
            <p className="mt-1 text-sm text-fog">
              <span className="font-medium text-paper">@{creator.handle}</span>
              <span className="mx-2 text-mist">/</span>
              {formatCount(creator.subscribers)} {tr("subscribers")}
              <span className="mx-2 text-mist">/</span>
              {vids.length} {tr("videos")}
            </p>
          </div>
        </div>
        <div className="sm:ml-auto sm:max-w-md">
          <p className="line-clamp-2 text-sm leading-relaxed text-fog">{creator.description}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <LiveNowButton channelId={creator.id} handle={creator.handle} />
            <SubscribeButton creatorId={creator.id} creatorName={creator.name} />
            <SupportButtons channelId={creator.id} channelName={creator.name} />
            <button onClick={async () => { const r = await shareLink(`/channel/${creator.handle}`, creator.name); if (r === "copied") toast(tr("Channel link copied")); }} className="inline-flex h-10 items-center gap-2 rounded-full border border-steel px-4 text-sm font-semibold hover:bg-graphite">
              <Share2 className="h-4 w-4" /> {tr("Share")}
            </button>
          </div>
        </div>
      </div>

      <div role="tablist" aria-label={tr("Channel sections")} className="no-scrollbar sticky top-[var(--header-h)] z-10 -mx-4 mt-6 flex gap-6 overflow-x-auto border-b border-steel bg-ink/95 px-4 backdrop-blur sm:-mx-6 sm:px-6">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("relative h-12 shrink-0 text-[15px] font-semibold transition-colors", tab === t ? "text-paper" : "text-fog hover:text-paper")}>
            {tr(t)}
            {tab === t && <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-volt" />}
          </button>
        ))}
      </div>

      <div className="py-6">
        {tab === "Videos" && <MembersShelf channelId={creator.id} channelName={creator.name} />}
        {tab === "Videos" && (
          vids.length ? (
            <>
              <div className="mb-5 flex gap-2">
                {(["latest", "popular", "oldest"] as const).map((s) => (
                  <button key={s} onClick={() => setSort(s)} aria-pressed={sort === s} className={cn("h-8 rounded-lg px-3 text-sm font-medium capitalize", sort === s ? "bg-paper text-ink" : "bg-graphite hover:bg-steel")}>{tr(s === "latest" ? "Latest" : s === "popular" ? "Popular" : "Oldest")}</button>
                ))}
              </div>
              <VideoGrid>{sorted.map((v) => <VideoCard key={v.id} video={v} />)}</VideoGrid>
            </>
          ) : <EmptyState icon={ListVideo} title={tr("No videos yet")} body={tr("{name} hasn't posted any videos.", { name: creator.name })} />
        )}
        {tab === "Shorts" && (
          shorts.length ? <div className="flex flex-wrap gap-3">{shorts.map((s) => <ShortCard key={s.id} short={s} />)}</div>
          : <EmptyState icon={ListVideo} title={tr("No Shorts yet")} body={tr("{name} hasn't posted any Shorts.", { name: creator.name })} />
        )}
        {tab === "Playlists" && (
          playlists.length ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {playlists.map((p) => {
                const first = catalog.getVideo(p.videoIds[0])!;
                return (
                  <Link key={p.id} href={`/watch/${first.id}`} className="group block rounded-xl">
                    <span className="relative block aspect-video overflow-hidden rounded-[var(--radius-thumb)] bg-charcoal">
                      <Image src={first.thumbnailUrl} alt="" fill sizes="320px" className="object-cover" />
                      <span className="absolute inset-y-0 right-0 flex w-2/5 flex-col items-center justify-center gap-1 bg-black/75 text-sm font-semibold text-white backdrop-blur">
                        <ListVideo className="h-5 w-5" />{p.videoIds.length} {p.videoIds.length === 1 ? "video" : "videos"}
                      </span>
                    </span>
                    <span className="mt-2.5 block font-semibold">{p.name}</span>
                    <span className="text-[13px] text-fog">{tr("Play all")}</span>
                  </Link>
                );
              })}
            </div>
          ) : <EmptyState icon={ListVideo} title={tr("No playlists yet")} body={tr("Playlists this creator makes will appear here.")} />
        )}
        {tab === "Community" && <CommunityTab channelId={creator.id} channelName={creator.name} handle={creator.handle} avatarUrl={creator.avatarUrl} />}
        {tab === "About" && (
          <div className="grid max-w-4xl gap-10 md:grid-cols-[1.4fr_1fr]">
            <div>
              <h2 className="font-display text-lg font-bold">{tr("Description")}</h2>
              <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-paper/90">{creator.description}</p>
              <h2 className="mt-8 font-display text-lg font-bold">{tr("Links")}</h2>
              <ul className="mt-2 space-y-2">
                {creator.links.map((l) => (
                  <li key={l.url}>
                    <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-2 text-sm text-volt hover:underline">
                      <ExternalLink className="h-4 w-4" />{l.label}<span className="text-fog">{l.url.replace("https://", "")}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <dl className="space-y-4 rounded-2xl border border-steel bg-charcoal p-5 text-sm">
              <div className="flex items-center gap-3"><CalendarDays className="h-4 w-4 text-fog" /><dt className="sr-only">{tr("Joined")}</dt><dd>{tr("Joined")}{" "}{formatDate(creator.joinedAt)}</dd></div>
              <div className="flex items-center gap-3"><Eye className="h-4 w-4 text-fog" /><dt className="sr-only">{tr("Views")}</dt><dd>{totalViews.toLocaleString("en-US")} {tr("views")}</dd></div>
              <div className="flex items-center gap-3"><MapPin className="h-4 w-4 text-fog" /><dt className="sr-only">{tr("Location")}</dt><dd>{creator.location}</dd></div>
              <div className="flex items-center gap-3"><ListVideo className="h-4 w-4 text-fog" /><dt className="sr-only">{tr("Category")}</dt><dd>{creator.primaryCategory}</dd></div>
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
