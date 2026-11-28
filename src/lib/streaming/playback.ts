/**
 * Resolves a provider-specific PlaybackRef into something the <Player> can play.
 * Client-safe: only public playback IDs are used here, never API secrets.
 */
import type { PlaybackRef } from "../types";

export interface PlaybackSource {
  kind: "hls" | "mp4";
  url: string;
  /** True when the media is a stand-in sample rather than the creator's actual upload. */
  isSample: boolean;
}

export function resolvePlayback(ref: PlaybackRef): PlaybackSource {
  switch (ref.provider) {
    case "mux":
      return { kind: "hls", url: `https://stream.mux.com/${ref.playbackId}.m3u8`, isSample: false };
    case "cloudflare":
      return {
        kind: "hls",
        url: `https://customer-${ref.customerCode}.cloudflarestream.com/${ref.videoUid}/manifest/video.m3u8`,
        isSample: false,
      };
    case "demo":
      return { kind: ref.kind, url: ref.url, isSample: true };
  }
}

export function posterFor(ref: PlaybackRef, fallback: string): string {
  if (ref.provider === "mux") return `https://image.mux.com/${ref.playbackId}/thumbnail.webp?width=1280`;
  return fallback;
}
