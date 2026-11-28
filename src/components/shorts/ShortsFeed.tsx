"use client";


import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Captions, ChevronDown, ChevronUp, Heart, MessageCircle, Pause, Play, Share2, Volume2, VolumeX, X } from "lucide-react";
import type { Short } from "@/lib/types";
import { catalog } from "@/lib/services/catalog";
import { useCatalogVersion } from "@/lib/data/useCatalogVersion";
import { resolvePlayback } from "@/lib/streaming/playback";
import { attachSource } from "@/lib/streaming/attach";
import { EmptyState } from "../ui/EmptyState";
import { Zap } from "lucide-react";
import { useLibrary } from "@/lib/store/library";
import { shareLink } from "@/lib/share";
import { cn, formatCount, timeAgo } from "@/lib/format";
import { Avatar } from "../ui/Avatar";
import { useToast } from "../ui/Toast";
import { VerifiedBadge } from "../ui/VerifiedBadge";

interface Shared {
  muted: boolean;
  setMuted: (m: boolean) => void;
  cc: boolean;
  setCc: (v: boolean) => void;
  openComments: (s: Short) => void;
}

function ShortItem({ short, active, shared }: { short: Short; active: boolean; shared: Shared }) {
  const ref = useRef<HTMLVideoElement>(null);
  const creator = catalog.getCreator(short.creatorId)!;
  const lib = useLibrary();
  const toast = useToast();
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [captionIdx, setCaptionIdx] = useState(0);
  const liked = lib.liked.includes(short.id);
  const following = lib.subscriptions.includes(creator.id);
  const src = resolvePlayback(short.playback);

  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    const detach = attachSource(el, src);
    el.play().catch(() => setPaused(true));
    return detach;
  }, [active, src.url, src.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (ref.current) ref.current.muted = shared.muted;
  }, [shared.muted]);

  const action = "flex flex-col items-center gap-1 text-xs font-semibold";
  const circle = "grid h-12 w-12 place-items-center rounded-full bg-white/10 backdrop-blur hover:bg-white/20 md:bg-graphite md:hover:bg-steel";

  return (
    <section data-short-id={short.id} aria-label={short.caption} className="flex h-[calc(100dvh-var(--header-h)-var(--mobile-nav-h)-env(safe-area-inset-bottom))] snap-start snap-always items-center justify-center md:h-[calc(100dvh-var(--header-h))] md:py-4">
      <div className="relative flex h-full items-end gap-4">
        <div className="relative h-full aspect-[9/16] max-w-[100vw] overflow-hidden bg-charcoal md:rounded-[18px]">
          <video
              ref={ref}
              poster={short.posterUrl}
              loop
              playsInline
              {...{ "x-webkit-airplay": "allow" }}
              muted={shared.muted}
              preload="none"
              onClick={() => { const el = ref.current; if (!el) return; if (el.paused) { el.play(); setPaused(false); } else { el.pause(); setPaused(true); } }}
              onPlay={() => setPaused(false)}
              onTimeUpdate={(e) => {
                const el = e.currentTarget;
                setProgress(el.duration ? el.currentTime / el.duration : 0);
                if (short.captions?.length && el.duration) setCaptionIdx(Math.min(short.captions.length - 1, Math.floor((el.currentTime / el.duration) * short.captions.length)));
              }}
              className="h-full w-full object-cover"
            />
          {paused && active && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <span className="grid h-16 w-16 place-items-center rounded-full bg-black/50"><Play className="ml-1 h-7 w-7 fill-white" /></span>
            </div>
          )}
          <div className="absolute inset-x-0 top-0 flex justify-end gap-2 bg-gradient-to-b from-black/60 to-transparent p-3">
            {short.captions && (
              <button onClick={() => shared.setCc(!shared.cc)} aria-pressed={shared.cc} aria-label={tr("Captions")} className={cn("grid h-9 w-9 place-items-center rounded-full bg-black/40", shared.cc && "text-volt")}>
                <Captions className="h-5 w-5" />
              </button>
            )}
            <button onClick={() => { const el = ref.current; if (!el) return; if (el.paused) el.play(); else el.pause(); setPaused(!el.paused ? false : true); }} aria-label={paused ? tr("Play") : tr("Pause")} className="grid h-9 w-9 place-items-center rounded-full bg-black/40">
              {paused ? <Play className="h-4 w-4 fill-white" /> : <Pause className="h-4 w-4 fill-white" />}
            </button>
            <button onClick={() => shared.setMuted(!shared.muted)} aria-label={shared.muted ? tr("Unmute") : tr("Mute")} className="grid h-9 w-9 place-items-center rounded-full bg-black/40">
              {shared.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
          </div>

          {shared.cc && short.captions && active && (
            <p className="absolute inset-x-6 bottom-40 text-center">
              <span className="rounded-md bg-black/75 px-2 py-1 text-[15px] font-semibold leading-loose [box-decoration-break:clone]">{short.captions[captionIdx]}</span>
            </p>
          )}

          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent p-4 pr-20 md:pr-4">
            <div className="flex items-center gap-2.5">
              <Link href={`/channel/${creator.handle}`} className="flex items-center gap-2 rounded-full">
                <Avatar name={creator.name} src={creator.avatarUrl || undefined} size={32} />
                <span className="text-sm font-semibold">@{creator.handle}</span>
                {creator.verified && <VerifiedBadge />}
              </Link>
              <button
                onClick={() => { lib.toggleSubscription(creator.id); toast(following ? `Unfollowed ${creator.name}` : `Following ${creator.name}`); }}
                aria-pressed={following}
                className={cn("h-7 rounded-full px-3 text-xs font-bold", following ? "bg-white/15 text-paper" : "bg-volt text-volt-ink")}
              >
                {following ? tr("Following") : tr("Follow")}
              </button>
            </div>
            <p className="mt-2 text-[15px] leading-snug">{short.caption}</p>
            <p className="mt-1 text-xs text-fog" suppressHydrationWarning>{formatCount(short.views)} {tr("views,")}{" "}{timeAgo(short.publishedAt)}</p>
          </div>
          <div className="absolute inset-x-0 bottom-0 h-0.5 bg-white/20"><div className="h-full bg-volt" style={{ width: `${progress * 100}%` }} /></div>

          {/* Mobile actions overlay the video */}
          <div className="absolute bottom-24 right-3 flex flex-col gap-4 md:hidden">
            {renderActions()}
          </div>
        </div>
        <div className="hidden flex-col gap-4 pb-2 md:flex">{renderActions()}</div>
      </div>
    </section>
  );

  function renderActions() {
    return (
      <>
        <button className={action} aria-pressed={liked} aria-label={tr("Like")} onClick={() => lib.toggleLike(short.id)}>
          <span className={circle}><Heart className={cn("h-6 w-6", liked && "fill-volt text-volt")} /></span>
          {formatCount(short.likes + (liked ? 1 : 0))}
        </button>
        <button className={action} aria-label={tr("Comments")} onClick={() => shared.openComments(short)}>
          <span className={circle}><MessageCircle className="h-6 w-6" /></span>
          {formatCount(short.commentCount)}
        </button>
        <button className={action} aria-label={tr("Share")} onClick={async () => { const r = await shareLink(`/shorts?id=${short.id}`, short.caption); if (r === "copied") toast(tr("Link copied")); }}>
          <span className={circle}><Share2 className="h-6 w-6" /></span>
          {tr("Share")}
        </button>
        <Link href={`/channel/${creator.handle}`} aria-label={`${creator.name} channel`} className="mx-auto mt-1 rounded-lg">
          <Avatar name={creator.name} src={creator.avatarUrl || undefined} size={40} className="rounded-lg" />
        </Link>
      </>
    );
  }
}

export function ShortsFeed() {
  useCatalogVersion();
  const params = useSearchParams();
  const shorts = catalog.listShorts();
  const startId = params.get("id");
  const [activeId, setActiveId] = useState(startId ?? shorts[0]?.id ?? "");
  const [muted, setMuted] = useState(true);
  const [cc, setCc] = useState(false);
  const [commentsFor, setCommentsFor] = useState<Short | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (startId) scroller.current?.querySelector(`[data-short-id="${startId}"]`)?.scrollIntoView();
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActiveId((e.target as HTMLElement).dataset.shortId!)),
      { root: scroller.current, threshold: 0.6 },
    );
    scroller.current?.querySelectorAll("[data-short-id]").forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [startId]);

  const step = (dir: number) => {
    const i = shorts.findIndex((s) => s.id === activeId);
    const next = shorts[Math.min(shorts.length - 1, Math.max(0, i + dir))];
    scroller.current?.querySelector(`[data-short-id="${next.id}"]`)?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea")) return;
      if (e.key === "ArrowDown") { e.preventDefault(); step(1); }
      if (e.key === "ArrowUp") { e.preventDefault(); step(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!shorts.length)
    return <EmptyState icon={Zap} title={tr("No Shorts yet")} body={tr("Upload a vertical video under a minute and mark it as a Short to post it here.")} />;

  const shared: Shared = { muted, setMuted, cc, setCc, openComments: setCommentsFor };
  const comments = commentsFor ? catalog.shortComments(commentsFor.id) : [];

  return (
    <div className="theme-dark relative bg-black">
      <div ref={scroller} className="no-scrollbar h-[calc(100dvh-var(--header-h)-var(--mobile-nav-h)-env(safe-area-inset-bottom))] snap-y snap-mandatory overflow-y-scroll overscroll-contain md:h-[calc(100dvh-var(--header-h))]">
        {shorts.map((s) => <ShortItem key={s.id} short={s} active={s.id === activeId} shared={shared} />)}
      </div>

      <div className="absolute right-6 top-1/2 hidden -translate-y-1/2 flex-col gap-3 lg:flex">
        <button onClick={() => step(-1)} aria-label={tr("Previous short")} className="grid h-12 w-12 place-items-center rounded-full bg-graphite hover:bg-steel"><ChevronUp className="h-6 w-6" /></button>
        <button onClick={() => step(1)} aria-label={tr("Next short")} className="grid h-12 w-12 place-items-center rounded-full bg-graphite hover:bg-steel"><ChevronDown className="h-6 w-6" /></button>
      </div>

      {commentsFor && (
        <div className="fixed inset-0 z-[60] flex animate-fade-in items-end justify-center bg-black/60 md:items-center" onClick={() => setCommentsFor(null)}>
          <div role="dialog" aria-label={tr("Comments")} onClick={(e) => e.stopPropagation()} className="max-h-[70dvh] w-full animate-pop overflow-hidden rounded-t-2xl border border-steel bg-charcoal md:max-w-md md:rounded-2xl">
            <div className="flex items-center justify-between border-b border-steel px-4 py-3">
              <p className="font-semibold">{formatCount(commentsFor.commentCount)} {tr("comments")}</p>
              <button onClick={() => setCommentsFor(null)} aria-label={tr("Close comments")} className="rounded-full p-1.5 hover:bg-graphite"><X className="h-5 w-5" /></button>
            </div>
            <ul className="thin-scrollbar max-h-[56dvh] space-y-5 overflow-y-auto p-4">
              {comments.map((c) => (
                <li key={c.id} className="flex gap-3">
                  <Avatar name={c.author} size={32} />
                  <div>
                    <p className="text-xs text-fog">@{c.authorHandle}</p>
                    <p className="mt-0.5 text-sm leading-relaxed">{c.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
