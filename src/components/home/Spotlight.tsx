"use client";


import { tr } from "@/lib/i18n";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Clock, Play, Volume2, VolumeX } from "lucide-react";
import type { Video } from "@/lib/types";
import { catalog } from "@/lib/services/catalog";
import { resolvePlayback } from "@/lib/streaming/playback";
import { attachSource } from "@/lib/streaming/attach";
import { useLibrary } from "@/lib/store/library";
import { formatDuration, formatViews, timeAgo } from "@/lib/format";
import { Avatar } from "../ui/Avatar";
import { VerifiedBadge } from "../ui/VerifiedBadge";
import { useToast } from "../ui/Toast";

/** The one loud moment on the homepage: the most-watched new upload, playing. */
export function Spotlight({ video }: { video: Video }) {
  const creator = catalog.getCreator(video.creatorId)!;
  const source = resolvePlayback(video.playback);
  const { watchLater, toggleWatchLater } = useLibrary();
  const toast = useToast();
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const saved = watchLater.includes(video.id);

  useEffect(() => {
    const el = ref.current;
    if (!el || !source.url || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.muted = true;
    const detach = attachSource(el, source, () => setPlaying(false));
    el.play().catch(() => {});
    return detach;
  }, [source.url, source.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section aria-label={tr("Featured video")} className="relative overflow-hidden rounded-[20px] border border-steel/60 bg-charcoal">
      <div className="grid lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Link href={`/watch/${video.id}`} className="relative block aspect-video overflow-hidden bg-ink" aria-label={`Watch ${video.title}`}>
          <Image src={video.thumbnailUrl} alt="" fill priority sizes="(min-width:1024px) 60vw, 100vw" className="object-cover" />
          {source.url && (
            <video
              ref={ref}
              muted={muted}
              loop
              playsInline
              onPlaying={() => setPlaying(true)}
              onError={() => setPlaying(false)}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${playing ? "opacity-100" : "opacity-0"}`}
            />
          )}
          {video.durationSec > 0 && <span className="absolute bottom-3 left-3 rounded-md bg-black/75 px-2 py-1 text-xs font-semibold tabular-nums text-white">{formatDuration(video.durationSec)}</span>}
        </Link>
        {playing && (
          <button
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? tr("Unmute preview") : tr("Mute preview")}
            className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/80 lg:right-[calc(39.2%+12px)]"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        )}

        <div className="flex flex-col justify-between gap-6 p-5 sm:p-7 lg:p-8">
          <div>
            <Link href={`/channel/${creator.handle}`} className="flex w-fit items-center gap-2.5 rounded-full text-sm text-fog hover:text-paper">
              <Avatar name={creator.name} src={creator.avatarUrl || undefined} size={32} />
              <span className="font-medium text-paper">{creator.name}</span>
              {creator.verified && <VerifiedBadge />}
            </Link>
            <h1 className="mt-5 font-display text-[28px] font-extrabold leading-[1.02] tracking-[-0.035em] text-paper sm:text-[38px] lg:text-[42px]">
              {video.title}
            </h1>
            <p className="mt-4 line-clamp-3 max-w-prose text-[15px] leading-relaxed text-fog">{video.description.split("\n")[0]}</p>
          </div>
          <div>
            <p className="mb-4 text-[13px] text-mist" suppressHydrationWarning>
              {formatViews(video.views)} · {timeAgo(video.publishedAt)}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Link href={`/watch/${video.id}`} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-volt px-4 sm:px-6 text-[15px] font-semibold text-volt-ink hover:bg-[#d6ff52]">
                <Play className="h-5 w-5 fill-current" />
                {tr("Watch now")}
              </Link>
              <button
                onClick={() => { toggleWatchLater(video.id); toast(saved ? tr("Removed from Watch Later") : tr("Saved to Watch Later")); }}
                aria-pressed={saved}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-steel px-4 sm:px-5 text-[15px] font-semibold hover:bg-graphite"
              >
                <Clock className="h-5 w-5" />
                {saved ? tr("Saved") : tr("Watch later")}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
