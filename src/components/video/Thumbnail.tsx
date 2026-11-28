"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Video } from "@/lib/types";
import { resolvePlayback } from "@/lib/streaming/playback";
import { attachSource } from "@/lib/streaming/attach";
import { cn, formatDuration } from "@/lib/format";
import { useLibrary } from "@/lib/store/library";

/** 16:9 thumbnail with duration, watch progress and a muted hover preview on fine pointers. */
export function Thumbnail({ video, sizes, priority, className, rounded = true }: { video: Video; sizes: string; priority?: boolean; className?: string; rounded?: boolean }) {
  const [hover, setHover] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { history } = useLibrary();
  const progress = history.find((h) => h.videoId === video.id);
  const pct = progress && video.durationSec ? Math.min(100, (progress.watchedSec / video.durationSec) * 100) : 0;
  const source = resolvePlayback(video.playback);
  const canPreview = Boolean(source.url);
  const previewRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = previewRef.current;
    if (!previewing || !el) return;
    el.muted = true;
    const detach = attachSource(el, source, () => setPreviewing(false));
    el.play().catch(() => {});
    return detach;
  }, [previewing, source.url, source.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return (
    <div
      className={cn("relative aspect-video w-full overflow-hidden bg-charcoal", rounded && "rounded-[var(--radius-thumb)]", className)}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse" || !canPreview) return;
        setHover(true);
        timer.current = setTimeout(() => setPreviewing(true), 650);
      }}
      onPointerLeave={() => {
        if (timer.current) clearTimeout(timer.current);
        setHover(false);
        setPreviewing(false);
      }}
    >
      {video.thumbnailUrl && <Image
        src={video.thumbnailUrl}
        alt=""
        fill
        sizes={sizes}
        priority={priority}
        onLoad={() => setLoaded(true)}
        className={cn("object-cover transition-[opacity,transform] duration-300", loaded ? "opacity-100" : "opacity-0", hover && "scale-[1.02]")}
      />}
      {!loaded && <div className="skeleton absolute inset-0" />}
      {previewing && (
        <video
          ref={previewRef}
          muted
          playsInline
          loop
          className="absolute inset-0 h-full w-full animate-fade-in object-cover"
        />
      )}
      {video.durationSec > 0 && (
        <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/80 px-1.5 py-0.5 text-[12px] font-semibold tabular-nums text-white">
          {formatDuration(video.durationSec)}
        </span>
      )}
      {pct > 0 && (
        <span className="absolute inset-x-0 bottom-0 h-[3px] bg-white/25">
          <span className="block h-full bg-volt" style={{ width: `${pct}%` }} />
        </span>
      )}
    </div>
  );
}
