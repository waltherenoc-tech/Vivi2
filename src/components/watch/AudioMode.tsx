"use client";

import { useEffect, useRef, useState } from "react";
import { Headphones, Pause, Play, RotateCcw, RotateCw, X } from "lucide-react";
import { tr } from "@/lib/i18n";
import type { PlaybackSource } from "@/lib/streaming/playback";
import { attachSource } from "@/lib/streaming/attach";
import { formatDuration } from "@/lib/format";

/**
 * Listen-only mode: plays the video's sound through an <audio> element, which keeps
 * playing with the screen off and shows lock-screen controls (Media Session).
 */
export function AudioMode({ source, title, artist, poster, startAt, onExit }: { source: PlaybackSource; title: string; artist?: string; poster: string; startAt: number; onExit: (at: number) => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(Math.max(0, startAt));
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    const detach = attachSource(el, source);
    const onMeta = () => {
      if (startAt >= 0) el.currentTime = startAt;
      el.play().catch(() => {});
    };
    el.addEventListener("loadedmetadata", onMeta, { once: true });
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title, artist: artist ?? "Vivi2", artwork: poster ? [{ src: poster, sizes: "512x512" }] : [] });
      navigator.mediaSession.setActionHandler("play", () => el.play());
      navigator.mediaSession.setActionHandler("pause", () => el.pause());
      navigator.mediaSession.setActionHandler("seekbackward", () => (el.currentTime = Math.max(0, el.currentTime - 10)));
      navigator.mediaSession.setActionHandler("seekforward", () => (el.currentTime = el.currentTime + 10));
    }
    return () => {
      detach();
      if ("mediaSession" in navigator) {
        for (const a of ["play", "pause", "seekbackward", "seekforward"] as MediaSessionAction[]) navigator.mediaSession.setActionHandler(a, null);
      }
    };
  }, [source, title, artist, poster, startAt]);

  const el = () => audio.current;
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 bg-black p-3 sm:gap-4 sm:p-4 text-white">
      <audio
        ref={audio}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
      />
      <button onClick={() => onExit(el()?.currentTime ?? time)} aria-label={tr("Back to video")} className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full hover:bg-white/10"><X className="h-5 w-5" /></button>
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {poster ? <img src={poster} alt="" className="hidden h-20 w-20 rounded-xl object-cover sm:block" /> : <span className="hidden h-20 w-20 place-items-center rounded-xl bg-white/10 sm:grid"><Headphones className="h-7 w-7" /></span>}
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-white/60"><Headphones className="h-3.5 w-3.5" />{tr("Audio mode")}</p>
          <p className="line-clamp-2 max-w-[42ch] font-semibold">{title}</p>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <button onClick={() => { const a = el(); if (a) a.currentTime = Math.max(0, a.currentTime - 10); }} aria-label={tr("Back 10 seconds")} className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10"><RotateCcw className="h-5 w-5" /></button>
        <button onClick={() => { const a = el(); if (!a) return; if (a.paused) a.play(); else a.pause(); }} aria-label={playing ? tr("Pause") : tr("Play")} className="grid h-14 w-14 place-items-center rounded-full bg-white text-black">
          {playing ? <Pause className="h-6 w-6 fill-black" /> : <Play className="ml-0.5 h-6 w-6 fill-black" />}
        </button>
        <button onClick={() => { const a = el(); if (a) a.currentTime = a.currentTime + 10; }} aria-label={tr("Forward 10 seconds")} className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10"><RotateCw className="h-5 w-5" /></button>
      </div>
      {startAt >= 0 && Number.isFinite(duration) && (
      <div className="flex w-full max-w-md items-center gap-3 text-xs tabular-nums text-white/70">
        <span>{formatDuration(time)}</span>
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/20">
            <div className="h-full rounded-full bg-lens" style={{ width: `${duration ? (Math.min(time, duration) / duration) * 100 : 0}%` }} />
          </div>
          <input type="range" min={0} max={duration || 0} step={1} value={Math.min(time, duration || 0)} onChange={(e) => { const a = el(); if (a) a.currentTime = Number(e.target.value); }} aria-label={tr("Seek")} className="range relative w-full" />
        </div>
        <span>{formatDuration(duration)}</span>
      </div>
      )}
      <p className="hidden text-center text-xs text-white/50 sm:block">{tr("Keeps playing with the screen off.")}</p>
    </div>
  );
}
