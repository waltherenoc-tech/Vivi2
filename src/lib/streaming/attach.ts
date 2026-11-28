"use client";

import type { PlaybackSource } from "./playback";

/**
 * True on Apple's WebKit: every browser on iPhone/iPad (including Vivi2 installed on the
 * home screen, whose user agent has no "Safari"), and Safari on the Mac.
 */
export function isAppleWebKit(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/Electron|Claude/i.test(ua)) return false;
  const iOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (iOS) return true;
  const appleVendor = /Apple/i.test(navigator.vendor ?? "");
  return appleVendor && /Macintosh/.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/i.test(ua);
}

/**
 * Native HLS on Apple devices: it's the only path where AirPlay sends picture and sound
 * (hls.js / MediaSource playback AirPlays audio only). Recent Chrome versions report
 * "maybe" for HLS but fail on some streams, so everything else uses hls.js.
 */
export function shouldUseNativeHls(el: HTMLMediaElement): boolean {
  if (typeof navigator === "undefined" || !el.canPlayType("application/vnd.apple.mpegurl")) return false;
  const hasMse = typeof window !== "undefined" && ("MediaSource" in window || "ManagedMediaSource" in window);
  return isAppleWebKit() || !hasMse;
}

/**
 * Attaches a playback source to a <video>. HLS uses native playback where the browser
 * supports it (Safari, iOS) and hls.js elsewhere. Returns a cleanup function.
 */
export function attachSource(el: HTMLVideoElement, source: PlaybackSource, onError?: () => void): () => void {
  if (!source.url) return () => {};
  let destroyed = false;
  let hls: { destroy(): void } | null = null;
  if (source.kind === "hls" && !shouldUseNativeHls(el)) {
    import("hls.js").then(({ default: Hls }) => {
      if (destroyed) return;
      if (!Hls.isSupported()) return onError?.();
      const h = new Hls({ capLevelToPlayerSize: true });
      h.on(Hls.Events.ERROR, (_e, data) => data.fatal && onError?.());
      h.loadSource(source.url);
      h.attachMedia(el);
      hls = h;
    });
  } else {
    el.src = source.url;
  }
  return () => {
    destroyed = true;
    hls?.destroy();
    el.removeAttribute("src");
    el.load();
  };
}
