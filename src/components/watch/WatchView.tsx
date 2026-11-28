"use client";


import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Clock, Flag, ListPlus, Share2, ThumbsDown, ThumbsUp } from "lucide-react";
import { ReportDialog } from "../moderation/ReportDialog";
import { SupportButtons } from "../money/SupportButtons";
import type { Video } from "@/lib/types";
import { catalog } from "@/lib/services/catalog";
import { isReal } from "@/lib/data/registry";
import { useCatalogVersion } from "@/lib/data/useCatalogVersion";
import { recordView } from "@/lib/services/remote";
import { related } from "@/lib/services/recommend";
import { posterFor, resolvePlayback } from "@/lib/streaming/playback";
import { useLibrary } from "@/lib/store/library";
import { shareLink } from "@/lib/share";
import { cn, formatCount, formatDate, formatViews, timeAgo } from "@/lib/format";
import { SubscribeButton } from "../channel/SubscribeButton";
import { Avatar } from "../ui/Avatar";
import { useToast } from "../ui/Toast";
import { VerifiedBadge } from "../ui/VerifiedBadge";
import { VideoRow } from "../video/VideoCard";
import { SaveDialog } from "../video/SaveDialog";
import { Comments } from "./Comments";
import { DownloadButton } from "./DownloadButton";
import { Player } from "./Player";

const pill = "inline-flex h-9 shrink-0 items-center whitespace-nowrap gap-2 rounded-full bg-graphite px-3.5 text-sm font-semibold hover:bg-steel";

export function WatchView({ video }: { video: Video }) {
  const creator = catalog.getCreator(video.creatorId)!;
  const lib = useLibrary();
  const toast = useToast();
  const [expanded, setExpanded] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const source = useMemo(() => resolvePlayback(video.playback), [video.playback]);
  const liked = lib.liked.includes(video.id);
  const disliked = lib.disliked.includes(video.id);
  const inLater = lib.watchLater.includes(video.id);

  const cv = useCatalogVersion();
  const { recordWatch } = lib;
  useEffect(() => {
    recordWatch(video.id, 0);
    if (isReal(video.id)) recordView(video.id);
  }, [video.id, recordWatch]);
  const onProgress = useCallback((sec: number) => recordWatch(video.id, sec), [video.id, recordWatch]);

  // Related list is computed once per video so it doesn't reshuffle while watching.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const up = useMemo(() => related(catalog.allVideos(), video, lib.signals, 14), [video.id, lib.hydrated, cv]);

  const [desc, ...rest] = video.description.split("\n\n");

  return (
    <div className="mx-auto flex max-w-[1760px] flex-col gap-6 sm:px-6 sm:pt-4 xl:flex-row">
      <div className="min-w-0 flex-1">
        <Player source={source} poster={posterFor(video.playback, video.thumbnailUrl)} title={video.title} onProgress={onProgress} />
        <div className="px-4 sm:px-0">
          {source.isSample && (
            <p className="mt-2 text-xs text-mist">{tr("Demo playback: a public sample clip stands in for this video until streaming is connected.")}</p>
          )}
          <h1 className="mt-3 font-display text-[20px] font-bold leading-snug tracking-[-0.015em] sm:text-[22px]">{video.title}</h1>

          <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              <Link href={`/channel/${creator.handle}`} className="flex min-w-0 items-center gap-3 rounded-full">
                <Avatar name={creator.name} src={creator.avatarUrl || undefined} size={40} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1 font-semibold">
                    <span className="truncate">{creator.name}</span>
                    {creator.verified && <VerifiedBadge />}
                  </span>
                  <span className="block text-xs text-fog">{formatCount(creator.subscribers)} {tr("subscribers")}</span>
                </span>
              </Link>
              <div className="ml-auto lg:ml-4"><SubscribeButton creatorId={creator.id} creatorName={creator.name} /></div>
            </div>

            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              <div className="flex shrink-0 overflow-hidden rounded-full bg-graphite">
                <button onClick={() => lib.toggleLike(video.id)} aria-pressed={liked} aria-label={tr("Like")} className="flex h-9 items-center gap-2 pl-3.5 pr-3 text-sm font-semibold hover:bg-steel">
                  <ThumbsUp className={cn("h-[18px] w-[18px]", liked && "fill-volt text-volt")} />
                  {formatCount(video.likes + (liked ? 1 : 0))}
                </button>
                <span className="my-2 w-px bg-steel" />
                <button onClick={() => lib.toggleDislike(video.id)} aria-pressed={disliked} aria-label={tr("Dislike")} className="flex h-9 items-center px-3 hover:bg-steel">
                  <ThumbsDown className={cn("h-[18px] w-[18px]", disliked && "fill-paper")} />
                </button>
              </div>
              <button className={pill} onClick={async () => { const r = await shareLink(`/watch/${video.id}`, video.title); if (r === "copied") toast(tr("Link copied")); else if (r === "failed") toast(tr("Couldn't copy the link"), { tone: "error" }); }}>
                <Share2 className="h-[18px] w-[18px]" /> {tr("Share")}
              </button>
              <button className={pill} aria-pressed={inLater} onClick={() => { lib.toggleWatchLater(video.id); toast(inLater ? tr("Removed from Watch Later") : tr("Saved to Watch Later")); }}>
                <Clock className={cn("h-[18px] w-[18px]", inLater && "text-volt")} /> {inLater ? tr("Saved") : tr("Watch later")}
              </button>
              <button className={pill} onClick={() => setSaveOpen(true)}>
                <ListPlus className="h-[18px] w-[18px]" /> {tr("Save")}
              </button>
              {isReal(video.id) && video.playback.provider === "mux" && <DownloadButton video={video} creatorName={creator.name} />}
              {isReal(video.id) && <SupportButtons channelId={creator.id} channelName={creator.name} videoId={video.id} size="sm" />}
              {isReal(video.id) && (
                <button className={pill} onClick={() => setReportOpen(true)} aria-label={tr("Report video")}>
                  <Flag className="h-[18px] w-[18px]" /> {tr("Report")}
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 rounded-xl bg-charcoal p-3.5 text-sm">
            <p className="font-semibold">
              {formatViews(video.views)}
              <span className="ml-2" suppressHydrationWarning title={formatDate(video.publishedAt)}>{timeAgo(video.publishedAt)}</span>
              <span className="ml-3 font-medium text-volt">{video.tags.slice(0, 3).map((t) => `#${t.replace(/\s+/g, "")}`).join("  ")}</span>
            </p>
            <div className={cn("mt-1.5 whitespace-pre-line leading-relaxed text-paper/90", !expanded && "line-clamp-2")}>
              {desc}
              {expanded && rest.map((p, i) => <p key={i} className="mt-3">{p}</p>)}
              {expanded && (
                <p className="mt-3 text-fog">
                  {tr("Category:")}{" "}<Link href={`/?c=${video.category}`} className="text-paper underline-offset-2 hover:underline">{video.category}</Link>
                </p>
              )}
            </div>
            <button onClick={() => setExpanded((e) => !e)} aria-expanded={expanded} className="mt-1.5 font-semibold text-paper hover:text-volt">
              {expanded ? tr("Show less") : tr("Show more")}
            </button>
          </div>

          {/* On mobile, recommendations come before comments. */}
          <div className="mt-6 space-y-4 xl:hidden">
            <h2 className="font-display text-lg font-bold">{tr("Up next")}</h2>
            {up.slice(0, 8).map((v) => <VideoRow key={v.id} video={v} />)}
          </div>

          <Comments initial={catalog.comments(video.id)} total={video.commentCount} videoId={video.id} />
        </div>
      </div>

      <aside aria-label={tr("Up next")} className="hidden w-[402px] shrink-0 space-y-3 xl:block">
        <h2 className="font-display text-lg font-bold">{tr("Up next")}</h2>
        {up.map((v) => <CompactRow key={v.id} video={v} />)}
      </aside>

      {saveOpen && <SaveDialog videoId={video.id} open onClose={() => setSaveOpen(false)} />}
      <ReportDialog open={reportOpen} onClose={() => setReportOpen(false)} target={{ videoId: video.id }} />
    </div>
  );
}

function CompactRow({ video }: { video: Video }) {
  const c = catalog.getCreator(video.creatorId)!;
  return (
    <Link href={`/watch/${video.id}`} className="group flex gap-2.5 rounded-xl">
      <span className="relative aspect-video w-[168px] shrink-0 overflow-hidden rounded-lg bg-charcoal">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={video.thumbnailUrl.replace("1280/720", "336/189")} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
      </span>
      <span className="min-w-0 py-0.5">
        <span className="line-clamp-2 text-[14px] font-semibold leading-snug">{video.title}</span>
        <span className="mt-1 flex items-center gap-1 text-xs text-fog">{c.name}{c.verified && <VerifiedBadge className="h-3 w-3" />}</span>
        <span className="block text-xs text-fog" suppressHydrationWarning>{formatViews(video.views)}, {timeAgo(video.publishedAt)}</span>
      </span>
    </Link>
  );
}
