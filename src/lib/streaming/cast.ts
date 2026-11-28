"use client";
/**
 * Google Cast (Chromecast, Google TV, Android TV) for Chrome on Android, Windows and Mac.
 * The Cast SDK sends the stream URL to the TV, which plays it itself in full quality,
 * so it works with hls.js playback (the browser's Remote Playback API does not).
 */
import { useEffect, useState } from "react";
import { isAppleWebKit } from "./attach";

/* Minimal typings for the parts of the Cast SDK we use. */
interface CastSession {
  loadMedia(req: unknown): Promise<unknown>;
}
interface CastContext {
  setOptions(o: Record<string, unknown>): void;
  getCastState(): string;
  getCurrentSession(): CastSession | null;
  requestSession(): Promise<unknown>;
  endCurrentSession(stop: boolean): void;
  addEventListener(type: string, cb: (e: { castState?: string; sessionState?: string }) => void): void;
  removeEventListener(type: string, cb: (e: { castState?: string; sessionState?: string }) => void): void;
}
type CastWindow = Window & {
  __onGCastApiAvailable?: (ok: boolean) => void;
  cast?: { framework: { CastContext: { getInstance(): CastContext }; CastContextEventType: Record<string, string>; CastState: Record<string, string>; SessionState: Record<string, string> } };
  chrome?: { cast?: { AutoJoinPolicy: Record<string, string>; media: Record<string, unknown> & { DEFAULT_MEDIA_RECEIVER_APP_ID: string } } };
};

let ready: Promise<boolean> | null = null;

/** Loads the Cast SDK once (Chrome-based browsers only). Resolves false where Cast isn't possible. */
export function loadCast(): Promise<boolean> {
  if (ready) return ready;
  ready = new Promise<boolean>((resolve) => {
    if (typeof window === "undefined" || isAppleWebKit() || !/Chrome|CriOS/.test(navigator.userAgent) || /Electron|Claude/.test(navigator.userAgent)) return resolve(false);
    const w = window as CastWindow;
    w.__onGCastApiAvailable = (ok) => {
      if (!ok || !w.cast || !w.chrome?.cast) return resolve(false);
      w.cast.framework.CastContext.getInstance().setOptions({
        receiverApplicationId: w.chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID,
        autoJoinPolicy: w.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED,
      });
      resolve(true);
    };
    const s = document.createElement("script");
    s.src = "https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1";
    s.async = true;
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
    setTimeout(() => resolve(false), 15000);
  });
  return ready;
}

function ctx(): CastContext | null {
  return (window as CastWindow).cast?.framework.CastContext.getInstance() ?? null;
}

/** Whether a Cast device is on the network, and whether we're casting right now. */
export function useCast(enabled: boolean) {
  const [available, setAvailable] = useState(false);
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let off = () => {};
    let alive = true;
    loadCast().then((ok) => {
      const c = ok && alive ? ctx() : null;
      const fw = (window as CastWindow).cast?.framework;
      if (!c || !fw) return;
      const sync = () => {
        const st = c.getCastState();
        setAvailable(st !== fw.CastState.NO_DEVICES_AVAILABLE);
        setConnected(st === fw.CastState.CONNECTED);
      };
      sync();
      c.addEventListener(fw.CastContextEventType.CAST_STATE_CHANGED, sync);
      off = () => c.removeEventListener(fw.CastContextEventType.CAST_STATE_CHANGED, sync);
    });
    return () => {
      alive = false;
      off();
    };
  }, [enabled]);
  return { available, connected };
}

/** Opens the device picker (if needed) and starts the video on the TV at `currentTime`. */
export async function castVideo(m: { url: string; title: string; poster?: string; currentTime: number; hls: boolean }): Promise<boolean> {
  const c = ctx();
  const w = window as CastWindow;
  const media = w.chrome?.cast?.media as
    | { MediaInfo: new (url: string, type: string) => Record<string, unknown>; GenericMediaMetadata: new () => Record<string, unknown>; LoadRequest: new (info: unknown) => Record<string, unknown>; StreamType: Record<string, string> }
    | undefined;
  if (!c || !media) return false;
  try {
    if (!c.getCurrentSession()) await c.requestSession();
    const session = c.getCurrentSession();
    if (!session) return false;
    const info = new media.MediaInfo(m.url, m.hls ? "application/x-mpegURL" : "video/mp4");
    info.streamType = media.StreamType.BUFFERED;
    const meta = new media.GenericMediaMetadata();
    meta.title = m.title;
    if (m.poster) meta.images = [{ url: m.poster }];
    info.metadata = meta;
    if (m.hls) {
      info.hlsSegmentFormat = "ts";
      info.hlsVideoSegmentFormat = "mpeg2_ts";
    }
    const req = new media.LoadRequest(info);
    req.currentTime = m.currentTime;
    req.autoplay = true;
    await session.loadMedia(req);
    return true;
  } catch {
    return false; // user closed the picker, or the TV refused the stream
  }
}

export function stopCasting() {
  ctx()?.endCurrentSession(true);
}
