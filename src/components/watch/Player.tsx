"use client";


import { tr } from "@/lib/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { Airplay, Captions, Cast, Check, Headphones, Loader2, Maximize, Minimize, Pause, PictureInPicture2, Play, RotateCcw, Settings, Tv, Volume1, Volume2, VolumeX } from "lucide-react";
import type { PlaybackSource } from "@/lib/streaming/playback";
import { cn, formatDuration } from "@/lib/format";
import { shouldUseNativeHls } from "@/lib/streaming/attach";
import { castVideo, stopCasting, useCast } from "@/lib/streaming/cast";
import { currentLang } from "@/lib/i18n";
import { AudioMode } from "./AudioMode";

type HlsLike = {
  levels: { height: number }[];
  subtitleTracks?: { lang?: string }[];
  subtitleTrack?: number;
  subtitleDisplay?: boolean;
  currentLevel: number;
  loadSource(url: string): void;
  attachMedia(el: HTMLMediaElement): void;
  on(event: string, cb: (...args: unknown[]) => void): void;
  destroy(): void;
};

interface RemotePlaybackLike {
  watchAvailability?: (cb: (available: boolean) => void) => Promise<number>;
  cancelWatchAvailability?: (id?: number) => Promise<void>;
  prompt: () => Promise<void>;
  onconnect: (() => void) | null;
  ondisconnect: (() => void) | null;
}

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/**
 * Vivi2 player. Plays HLS (Mux / Cloudflare Stream manifests, via hls.js where the
 * browser lacks native support) and progressive MP4. Custom controls with keyboard
 * shortcuts: Space/K play, J/L or arrows seek, M mute, F fullscreen, I picture-in-picture.
 */
type PlayerProps = { source: PlaybackSource; poster: string; title: string; onProgress?: (sec: number) => void; autoPlay?: boolean; live?: boolean };

export function Player(props: PlayerProps) {
  return <NativePlayer {...props} />;
}

function NativePlayer({ source, poster, title, onProgress, autoPlay = true, live = false }: PlayerProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const hls = useRef<HlsLike | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [ccAvailable, setCcAvailable] = useState(false);
  const [ccOn, setCcOn] = useState(false);
  const [audioAt, setAudioAt] = useState<number | null>(null);
  const [waiting, setWaiting] = useState(true);
  const [error, setError] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [menu, setMenu] = useState<null | "main" | "speed" | "quality">(null);
  const [levels, setLevels] = useState<number[]>([]); // heights
  const [level, setLevel] = useState(-1); // -1 auto
  const [pipSupported, setPipSupported] = useState(false);
  const [airplayAvailable, setAirplayAvailable] = useState(false);
  const [castAvailable, setCastAvailable] = useState(false);
  const [onTv, setOnTv] = useState(false);
  // Google Cast (Chromecast / Google TV) on Chrome: Android, Windows, Mac.
  const gcast = useCast(true);
  const [hoverPct, setHoverPct] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Attach source
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let cancelled = false;
    setError(false);
    setWaiting(true);
    setLevels([]);
    setLevel(-1);
    if (source.kind === "hls" && !shouldUseNativeHls(el)) {
      import("hls.js").then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) return setError(true);
        const h = new Hls({ capLevelToPlayerSize: true }) as unknown as HlsLike;
        hls.current = h;
        h.on(Hls.Events.MANIFEST_PARSED, () => {
          setLevels(h.levels.map((l) => l.height));
          if (autoPlay) el.play().catch(() => {});
        });
        h.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => setCcAvailable((h.subtitleTracks?.length ?? 0) > 0));
        h.on(Hls.Events.ERROR, (_e, data) => {
          if ((data as { fatal?: boolean })?.fatal) setError(true);
        });
        h.loadSource(source.url);
        h.attachMedia(el);
      });
    } else {
      el.src = source.url;
      if (autoPlay) el.play().catch(() => {});
    }
    return () => {
      cancelled = true;
      hls.current?.destroy();
      hls.current = null;
      el.removeAttribute("src");
      el.load();
    };
  }, [source.url, source.kind, autoPlay, attempt]);

  // Captions (Mux auto-generated subtitles arrive as HLS subtitle tracks).
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const tracks = el.textTracks;
    const check = () => {
      if (Array.from(tracks).some((t) => t.kind === "subtitles" || t.kind === "captions")) setCcAvailable(true);
    };
    check();
    tracks.addEventListener("addtrack", check);
    return () => tracks.removeEventListener("addtrack", check);
  }, [source.url]);

  const toggleCaptions = useCallback(() => {
    const el = video.current;
    const on = !ccOn;
    const h = hls.current;
    if (h && h.subtitleTracks?.length) {
      const pref = h.subtitleTracks.findIndex((t) => t.lang?.startsWith(currentLang()));
      h.subtitleDisplay = on;
      h.subtitleTrack = on ? Math.max(0, pref) : -1;
    }
    if (el) {
      const subs = Array.from(el.textTracks).filter((t) => t.kind === "subtitles" || t.kind === "captions");
      const pick = Math.max(0, subs.findIndex((t) => t.language?.startsWith(currentLang())));
      subs.forEach((t, i) => (t.mode = on && i === pick ? "showing" : "disabled"));
    }
    setCcOn(on);
  }, [ccOn]);

  // AirPlay (Safari on Mac, iPhone, iPad) and Remote Playback / Chromecast (Chrome, Android).
  useEffect(() => {
    const el = video.current as (HTMLVideoElement & { webkitCurrentPlaybackTargetIsWireless?: boolean }) | null;
    if (!el) return;
    const onAvail = (e: Event) => setAirplayAvailable((e as Event & { availability?: string }).availability === "available");
    const onWireless = () => setOnTv(Boolean(el.webkitCurrentPlaybackTargetIsWireless));
    const hasAirplay = typeof window !== "undefined" && "WebKitPlaybackTargetAvailabilityEvent" in window;
    if (hasAirplay) {
      el.addEventListener("webkitplaybacktargetavailabilitychanged", onAvail);
      el.addEventListener("webkitcurrentplaybacktargetiswirelesschanged", onWireless);
    }
    const remote = (el as HTMLVideoElement & { remote?: RemotePlaybackLike }).remote;
    let watchId: number | undefined;
    if (!hasAirplay && remote?.watchAvailability) {
      remote.watchAvailability((a) => setCastAvailable(a)).then((id) => (watchId = id)).catch(() => setCastAvailable(false));
      remote.onconnect = () => setOnTv(true);
      remote.ondisconnect = () => setOnTv(false);
    }
    return () => {
      if (hasAirplay) {
        el.removeEventListener("webkitplaybacktargetavailabilitychanged", onAvail);
        el.removeEventListener("webkitcurrentplaybacktargetiswirelesschanged", onWireless);
      }
      if (remote && watchId !== undefined) remote.cancelWatchAvailability?.(watchId).catch(() => {});
    };
  }, [source.url]);

  const showAirplayPicker = useCallback(() => {
    const el = video.current as (HTMLVideoElement & { webkitShowPlaybackTargetPicker?: () => void }) | null;
    el?.webkitShowPlaybackTargetPicker?.();
  }, []);

  const showCastPicker = useCallback(async () => {
    const el = video.current as (HTMLVideoElement & { remote?: RemotePlaybackLike }) | null;
    if (gcast.available) {
      const ok = await castVideo({ url: source.url, title, poster, currentTime: el?.currentTime ?? 0, hls: source.kind === "hls" });
      if (ok) el?.pause();
      return;
    }
    el?.remote?.prompt().catch(() => {});
  }, [gcast.available, source.url, source.kind, title, poster]);

  // While Google Cast is playing on the TV, keep the phone quiet.
  useEffect(() => {
    if (gcast.connected) video.current?.pause();
  }, [gcast.connected]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- feature detection after mount
    setPipSupported(typeof document !== "undefined" && "pictureInPictureEnabled" in document && document.pictureInPictureEnabled);
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Report watch progress every ~5 s for history and recommendations.
  const lastReport = useRef(0);
  useEffect(() => {
    if (!onProgress) return;
    if (Math.abs(time - lastReport.current) >= 5) {
      lastReport.current = time;
      onProgress(time);
    }
  }, [time, onProgress]);

  const showControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!video.current?.paused) {
        setControlsVisible(false);
        setMenu(null);
      }
    }, 2600);
  }, []);

  const togglePlay = useCallback(() => {
    const el = video.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => {});
    else el.pause();
    showControls();
  }, [showControls]);

  const seekBy = useCallback((d: number) => {
    const el = video.current;
    if (!el) return;
    el.currentTime = Math.min(Math.max(0, el.currentTime + d), el.duration || 0);
    showControls();
  }, [showControls]);

  const toggleMute = useCallback(() => {
    const el = video.current;
    if (!el) return;
    el.muted = !el.muted;
    if (!el.muted && el.volume === 0) el.volume = 0.5;
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen();
    else wrap.current?.requestFullscreen?.().catch(() => {});
  }, []);

  const togglePip = useCallback(async () => {
    const el = video.current;
    if (!el) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await el.requestPictureInPicture();
    } catch {}
  }, []);

  const selectLevel = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    const i = Number(e.currentTarget.dataset.level);
    if (hls.current) hls.current.currentLevel = i;
    setLevel(i);
    setMenu(null);
  }, []);

  function onKey(e: React.KeyboardEvent) {
    if ((e.target as HTMLElement).tagName === "INPUT" && (e.target as HTMLInputElement).type !== "range") return;
    const k = e.key.toLowerCase();
    const map: Record<string, () => void> = {
      " ": togglePlay, k: togglePlay, j: () => seekBy(-10), l: () => seekBy(10),
      arrowleft: () => seekBy(-5), arrowright: () => seekBy(5), m: toggleMute, f: toggleFullscreen, i: togglePip,
    };
    if (map[k]) { e.preventDefault(); map[k](); }
  }

  const pct = duration ? (time / duration) * 100 : 0;
  const bufPct = duration ? (buffered / duration) * 100 : 0;
  const VolIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const visible = controlsVisible || !playing || menu !== null;

  return (
    <div
      ref={wrap}
      tabIndex={0}
      onKeyDown={onKey}
      onPointerMove={showControls}
      onPointerLeave={() => playing && setControlsVisible(false)}
      aria-label={tr("Video player: {title}", { title })}
      className={cn("theme-dark group/player relative aspect-video w-full select-none overflow-hidden bg-black focus-visible:outline-none sm:rounded-[16px]", fullscreen && "sm:rounded-none", !visible && "cursor-none")}
    >
      <video
        ref={video}
        poster={poster}
        playsInline
        preload="metadata"
        {...{ "x-webkit-airplay": "allow" }}
        className="h-full w-full"
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        onPlay={() => { setPlaying(true); showControls(); }}
        onPause={() => { setPlaying(false); setControlsVisible(true); }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onProgress={(e) => { const b = e.currentTarget.buffered; if (b.length) setBuffered(b.end(b.length - 1)); }}
        onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
        onRateChange={(e) => setSpeed(e.currentTarget.playbackRate)}
        onWaiting={() => setWaiting(true)}
        onCanPlay={() => setWaiting(false)}
        onPlaying={() => setWaiting(false)}
        onError={() => source.kind === "mp4" && setError(true)}
      />

      {audioAt !== null && (
        <AudioMode
          source={source}
          title={title}
          poster={poster}
          startAt={audioAt}
          onExit={(at) => { setAudioAt(null); const el = video.current; if (el) { if (!live) el.currentTime = at; el.play().catch(() => {}); } }}
        />
      )}

      {(onTv || gcast.connected) && (
        <div className={cn("absolute inset-0 grid place-items-center text-center", gcast.connected ? "z-20 bg-black" : "pointer-events-none bg-black/80")}>
          <div>
            <Tv className="mx-auto h-10 w-10 text-volt" />
            <p className="mt-3 font-semibold">{tr("Playing on your TV")}</p>
            <p className="mt-1 text-sm text-fog">
              {gcast.connected ? tr("Control it from your TV remote or the Cast notification.") : tr("Use the controls here to play, pause and seek.")}
            </p>
            {gcast.connected && (
              <button onClick={stopCasting} className="mt-4 inline-flex h-9 items-center rounded-full bg-paper px-4 text-sm font-semibold text-ink">
                {tr("Stop casting")}
              </button>
            )}
          </div>
        </div>
      )}

      {waiting && !error && !onTv && !gcast.connected && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <Loader2 className="h-12 w-12 animate-spin text-paper/80" />
        </div>
      )}

      {error && (
        <div className="absolute inset-0 grid place-items-center bg-black/85 p-6 text-center">
          <div>
            <p className="font-semibold">{tr("This video couldn't load")}</p>
            <p className="mt-1 text-sm text-fog">{tr("Check your connection, then try again.")}</p>
            <button onClick={() => setAttempt((a) => a + 1)} className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-paper px-4 text-sm font-semibold text-ink">
              <RotateCcw className="h-4 w-4" /> {tr("Try again")}
            </button>
          </div>
        </div>
      )}

      {!playing && !waiting && !error && (
        <button onClick={togglePlay} aria-label={tr("Play")} className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-volt text-volt-ink shadow-2xl">
          <Play className="ml-1 h-7 w-7 fill-current" />
        </button>
      )}

      {/* Controls */}
      <div className={cn("absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent px-3 pb-2 pt-12 transition-opacity duration-200", visible ? "opacity-100" : "pointer-events-none opacity-0")}>
        {/* Progress */}
        {!live && (<div
          className="group/progress relative h-4 cursor-pointer"
          onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHoverPct(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))); }}
          onPointerLeave={() => setHoverPct(null)}
        >
          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/20 transition-[height] group-hover/progress:h-1.5">
            <div className="absolute inset-y-0 left-0 rounded-full bg-white/30" style={{ width: `${bufPct}%` }} />
            <div className="absolute inset-y-0 left-0 rounded-full bg-volt" style={{ width: `${pct}%` }} />
          </div>
          {hoverPct !== null && duration > 0 && (
            <span className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded bg-black/90 px-1.5 py-0.5 text-xs tabular-nums" style={{ left: `${hoverPct * 100}%` }}>
              {formatDuration(hoverPct * duration)}
            </span>
          )}
          <input
            type="range"
            aria-label={tr("Seek")}
            min={0}
            max={duration || 0}
            step={0.1}
            value={time}
            onChange={(e) => { if (video.current) video.current.currentTime = Number(e.target.value); }}
            className="range absolute inset-0 h-full w-full opacity-0"
          />
        </div>)}

        <div className="mt-1 flex items-center gap-1 text-paper">
          <button onClick={togglePlay} aria-label={playing ? tr("Pause (k)") : tr("Play (k)")} className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
            {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}
          </button>
          <div className="group/vol flex items-center">
            <button onClick={toggleMute} aria-label={muted ? tr("Unmute (m)") : tr("Mute (m)")} className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
              <VolIcon className="h-5 w-5" />
            </button>
            <input
              type="range"
              aria-label={tr("Volume")}
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => { const el = video.current; if (!el) return; el.volume = Number(e.target.value); el.muted = el.volume === 0; }}
              className="range h-1 w-0 rounded-full opacity-0 transition-[width,opacity] duration-200 group-hover/vol:w-20 group-hover/vol:opacity-100 focus-visible:w-20 focus-visible:opacity-100"
              style={{ background: `linear-gradient(to right, var(--color-paper) ${(muted ? 0 : volume) * 100}%, rgba(255,255,255,.25) 0)` }}
            />
          </div>
          {live ? (
            <button
              onClick={() => { const el = video.current; if (el && el.seekable.length) { el.currentTime = el.seekable.end(el.seekable.length - 1) - 1; el.play().catch(() => {}); } }}
              title={tr("Go to live")}
              className="ml-2 inline-flex items-center gap-1.5 rounded-full bg-lens px-2.5 py-1 text-[11px] font-bold uppercase text-white"
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />{tr("Live")}
            </button>
          ) : (
            <span className="ml-2 text-[13px] tabular-nums text-paper/90">
              {formatDuration(time)} <span className="text-fog">/ {formatDuration(duration)}</span>
            </span>
          )}

          <div className="ml-auto flex items-center gap-1">
            <div className="relative">
              <button onClick={() => setMenu((m) => (m ? null : "main"))} aria-label={tr("Settings")} aria-expanded={menu !== null} className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
                <Settings className={cn("h-5 w-5 transition-transform", menu && "rotate-45")} />
              </button>
              {menu && (
                <div role="menu" className="absolute bottom-12 right-0 w-56 animate-pop rounded-xl border border-white/10 bg-black/90 py-1.5 text-sm backdrop-blur-xl">
                  {menu === "main" && (
                    <>
                      <button role="menuitem" onClick={() => setMenu("speed")} className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-white/10">
                        {tr("Playback speed")}{" "}<span className="text-fog">{speed === 1 ? tr("Normal") : `${speed}×`}</span>
                      </button>
                      <button role="menuitem" onClick={() => levels.length && setMenu("quality")} disabled={!levels.length} className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-white/10 disabled:cursor-default disabled:hover:bg-transparent">
                        {tr("Quality")}{" "}<span className="text-fog">{levels.length ? (level === -1 ? tr("Auto") : `${levels[level]}p`) : tr("Source")}</span>
                      </button>
                    </>
                  )}
                  {menu === "speed" &&
                    SPEEDS.map((s) => (
                      <button key={s} role="menuitemradio" aria-checked={s === speed} onClick={() => { if (video.current) video.current.playbackRate = s; setMenu(null); }} className="flex w-full items-center gap-3 px-4 py-2 hover:bg-white/10">
                        <Check className={cn("h-4 w-4", s === speed ? "text-volt" : "invisible")} />
                        {s === 1 ? tr("Normal") : `${s}×`}
                      </button>
                    ))}
                  {menu === "quality" &&
                    [-1, ...levels.map((_, i) => i).sort((a, b) => levels[b] - levels[a])].map((i) => (
                      <button key={i} role="menuitemradio" aria-checked={i === level} data-level={i} onClick={selectLevel} className="flex w-full items-center gap-3 px-4 py-2 hover:bg-white/10">
                        <Check className={cn("h-4 w-4", i === level ? "text-volt" : "invisible")} />
                        {i === -1 ? tr("Auto") : `${levels[i]}p`}
                      </button>
                    ))}
                </div>
              )}
            </div>
            {ccAvailable && (
              <button onClick={toggleCaptions} aria-pressed={ccOn} aria-label={tr("Captions")} title={tr("Captions")} className={cn("grid h-10 w-10 place-items-center rounded-full hover:bg-white/10", ccOn && "text-volt")}>
                <Captions className="h-5 w-5" />
              </button>
            )}
            <button onClick={() => { const el = video.current; el?.pause(); setAudioAt(live ? -1 : el?.currentTime ?? 0); }} aria-label={tr("Audio mode")} title={tr("Audio mode")} className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
              <Headphones className="h-5 w-5" />
            </button>
            {airplayAvailable && (
              <button onClick={showAirplayPicker} aria-label={tr("AirPlay")} title={tr("AirPlay")} className={cn("grid h-10 w-10 place-items-center rounded-full hover:bg-white/10", onTv && "text-volt")}>
                <Airplay className="h-5 w-5" />
              </button>
            )}
            {(castAvailable || gcast.available) && (
              <button onClick={showCastPicker} aria-label={tr("Cast to TV")} title={tr("Cast to TV")} className={cn("grid h-10 w-10 place-items-center rounded-full hover:bg-white/10", (onTv || gcast.connected) && "text-volt")}>
                <Cast className="h-5 w-5" />
              </button>
            )}
            {pipSupported && (
              <button onClick={togglePip} aria-label={tr("Picture in picture (i)")} className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
                <PictureInPicture2 className="h-5 w-5" />
              </button>
            )}
            <button onClick={toggleFullscreen} aria-label={fullscreen ? tr("Exit full screen (f)") : tr("Full screen (f)")} className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
              {fullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
