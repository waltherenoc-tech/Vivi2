import "server-only";
import type { DirectUpload, StreamingProvider, UploadState } from "./provider";

const API = "https://api.mux.com/video/v1";

function authHeader() {
  const id = process.env.MUX_TOKEN_ID;
  const secret = process.env.MUX_TOKEN_SECRET;
  if (!id || !secret) throw new Error("Mux credentials are not configured");
  return `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;
}

async function mux<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: authHeader(), "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Mux ${path} failed with ${res.status}`);
  return ((await res.json()) as { data: T }).data;
}

export const muxProvider: StreamingProvider = {
  name: "mux",
  async createDirectUpload({ corsOrigin, passthrough, captions }): Promise<DirectUpload> {
    const data = await mux<{ id: string; url: string }>("/uploads", {
      method: "POST",
      body: JSON.stringify({
        cors_origin: corsOrigin,
        new_asset_settings: {
          playback_policy: ["public"],
          video_quality: "basic",
          passthrough,
          static_renditions: [{ resolution: "highest" }],
          // Auto-generated captions from the video's audio (Mux).
          ...(captions ? { inputs: [{ generated_subtitles: [{ language_code: captions, name: captions === "es" ? "Español (automático)" : "English (auto)" }] }] } : {}),
        },
      }),
    });
    return { uploadId: data.id, uploadUrl: data.url };
  },
  async getUploadState(uploadId): Promise<UploadState> {
    const up = await mux<{ status: string; asset_id?: string; error?: { message: string } }>(`/uploads/${uploadId}`);
    if (up.status === "errored") return { stage: "errored", message: up.error?.message ?? "Upload failed" };
    if (!up.asset_id) return { stage: "waiting" };
    const asset = await mux<{ status: string; duration?: number; playback_ids?: { id: string }[] }>(`/assets/${up.asset_id}`);
    if (asset.status === "errored") return { stage: "errored", message: "Encoding failed" };
    if (asset.status === "ready" && asset.playback_ids?.[0])
      return { stage: "ready", assetId: up.asset_id, playbackId: asset.playback_ids[0].id, durationSec: asset.duration };
    return { stage: "processing", assetId: up.asset_id };
  },
  deleteAsset: (assetId) => deleteMuxAsset(assetId),
};

interface RenditionFile { name?: string; ext?: string; status?: string; resolution?: string; filesize?: string | number }

export type Mp4State = { state: "ready"; file: string; bytes?: number } | { state: "preparing" } | { state: "unavailable" };

/**
 * Returns the downloadable MP4 for an asset. If the asset has none yet, asks Mux
 * to create one ("highest" static rendition) and reports "preparing".
 */
export async function ensureMp4(assetId: string): Promise<Mp4State> {
  const asset = await mux<{ status: string; static_renditions?: { status?: string; files?: RenditionFile[] } }>(`/assets/${assetId}`);
  if (asset.status !== "ready") return { state: "preparing" };
  const sr = asset.static_renditions;
  const mp4s = (sr?.files ?? []).filter((f) => (f.ext ?? f.name?.split(".").pop()) === "mp4");
  const ready = mp4s.find((f) => (f.status ?? sr?.status) === "ready");
  if (ready?.name) return { state: "ready", file: ready.name, bytes: ready.filesize ? Number(ready.filesize) : undefined };
  if (mp4s.some((f) => ["preparing", "ready"].includes(f.status ?? sr?.status ?? ""))) return { state: "preparing" };
  if (mp4s.length && mp4s.every((f) => ["skipped", "errored"].includes(f.status ?? ""))) return { state: "unavailable" };
  const res = await fetch(`${API}/assets/${assetId}/static-renditions`, {
    method: "POST",
    headers: { Authorization: authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify({ resolution: "highest" }),
  });
  // 400/409 here usually means a rendition was requested a moment ago.
  if (!res.ok && res.status >= 500) throw new Error(`Mux static rendition failed with ${res.status}`);
  return { state: "preparing" };
}

export async function deleteMuxAsset(assetId: string) {
  const res = await fetch(`${API}/assets/${assetId}`, { method: "DELETE", headers: { Authorization: authHeader() } });
  if (!res.ok && res.status !== 404) throw new Error(`Mux delete failed with ${res.status}`);
}

/** Verifies a Mux webhook signature header ("t=…,v1=…") against MUX_WEBHOOK_SECRET. */
export async function verifyMuxSignature(rawBody: string, header: string | null): Promise<boolean> {
  const secret = process.env.MUX_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=") as [string, string]));
  const t = parts.t;
  const v1 = parts.v1;
  if (!t || !v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // 5 minute tolerance
  const { createHmac, timingSafeEqual } = await import("node:crypto");
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(v1);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isMuxConfigured() {
  return Boolean(process.env.MUX_TOKEN_ID && process.env.MUX_TOKEN_SECRET);
}

// ── Live streaming ────────────────────────────────────────────────────────────

export const LIVE_RTMP_URL = "rtmps://global-live.mux.com:443/app";

interface MuxLive { id: string; stream_key: string; status: string; playback_ids?: { id: string }[] }

/** Creates a Mux live stream for a channel; recordings become regular videos (see the Mux webhook). */
export async function createLiveStream(channelId: string) {
  const s = await mux<MuxLive>("/live-streams", {
    method: "POST",
    body: JSON.stringify({
      playback_policy: ["public"],
      passthrough: channelId,
      reconnect_window: 60,
      latency_mode: "low",
      new_asset_settings: { playback_policy: ["public"], passthrough: `live:${channelId}` },
    }),
  });
  return { streamId: s.id, streamKey: s.stream_key, playbackId: s.playback_ids?.[0]?.id ?? null };
}

export async function resetLiveStreamKey(streamId: string) {
  const s = await mux<MuxLive>(`/live-streams/${streamId}/reset-stream-key`, { method: "POST" });
  return s.stream_key;
}

/** Ends the current broadcast right away (the encoder is disconnected). */
export async function completeLiveStream(streamId: string) {
  await mux<unknown>(`/live-streams/${streamId}/complete`, { method: "PUT" });
}
