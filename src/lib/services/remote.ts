/**
 * Reads real content from Supabase (browser client, public anon/publishable key).
 * Row Level Security decides what each viewer can see.
 */
import { getSupabase } from "../supabase/client";
import { addContent } from "../data/registry";
import { CATEGORIES, type Category, type Creator, type PlaybackRef, type Short, type Video, type Visibility } from "../types";

export interface ChannelRow {
  id: string;
  owner_id: string;
  handle: string;
  name: string;
  description: string;
  avatar_url: string | null;
  banner_url: string | null;
  links: { label: string; url: string }[] | null;
  verified: boolean;
  subscriber_count: number;
  created_at: string;
}

export interface VideoRow {
  removed_at?: string | null;
  id: string;
  channel_id: string;
  title: string;
  description: string;
  category_id: number | null;
  is_short: boolean;
  visibility: Visibility;
  status: "draft" | "uploading" | "processing" | "ready" | "errored";
  made_for_kids: boolean;
  provider: "mux" | "cloudflare";
  playback_id: string | null;
  provider_upload_id: string | null;
  duration_sec: number | null;
  thumbnail_url: string | null;
  view_count: number;
  like_count: number;
  comment_count: number;
  published_at: string | null;
  created_at: string;
  channels?: ChannelRow | null;
  video_tags?: { tag: string }[];
}

export const VIDEO_SELECT = "*, channels(*), video_tags(tag)";

const category = (id: number | null): Category => (id && CATEGORIES[id - 1]) || "Entertainment";

export function channelToCreator(c: ChannelRow): Creator {
  return {
    id: c.id,
    handle: c.handle,
    name: c.name,
    verified: c.verified,
    subscribers: c.subscriber_count,
    description: c.description || "",
    joinedAt: c.created_at,
    location: "",
    avatarUrl: c.avatar_url ?? "",
    bannerUrl: c.banner_url ?? "",
    links: Array.isArray(c.links) ? c.links : [],
    primaryCategory: "Entertainment",
  };
}

function refFor(r: VideoRow): PlaybackRef {
  if (!r.playback_id) return { provider: "demo", kind: "mp4", url: "" };
  return { provider: "mux", playbackId: r.playback_id };
}

export function thumbFor(r: VideoRow) {
  if (r.thumbnail_url) return r.thumbnail_url;
  if (r.playback_id) return `https://image.mux.com/${r.playback_id}/thumbnail.webp?width=1280&time=2`;
  return "";
}

export function rowToVideo(r: VideoRow): Video {
  return {
    id: r.id,
    title: r.title,
    description: r.description || "",
    creatorId: r.channel_id,
    category: category(r.category_id),
    tags: (r.video_tags ?? []).map((t) => t.tag),
    durationSec: r.duration_sec ?? 0,
    views: Number(r.view_count),
    likes: r.like_count,
    commentCount: r.comment_count,
    publishedAt: r.published_at ?? r.created_at,
    thumbnailUrl: thumbFor(r),
    playback: refFor(r),
    visibility: r.visibility,
  };
}

export function rowToShort(r: VideoRow): Short {
  return {
    id: r.id,
    caption: r.title,
    creatorId: r.channel_id,
    views: Number(r.view_count),
    likes: r.like_count,
    commentCount: r.comment_count,
    publishedAt: r.published_at ?? r.created_at,
    posterUrl: r.playback_id ? `https://image.mux.com/${r.playback_id}/thumbnail.webp?width=720&height=1280&fit_mode=smartcrop&time=1` : thumbFor(r),
    playback: refFor(r),
  };
}

function ingest(rows: VideoRow[]) {
  const creators = new Map<string, Creator>();
  for (const r of rows) if (r.channels) creators.set(r.channels.id, channelToCreator(r.channels));
  const ready = rows.filter((r) => r.status === "ready" && r.playback_id);
  addContent({
    creators: [...creators.values()],
    videos: ready.filter((r) => !r.is_short).map(rowToVideo),
    shorts: ready.filter((r) => r.is_short).map(rowToShort),
  });
}

let feedPromise: Promise<void> | null = null;

/** Loads the public feed once per page load. */
export function loadFeed(): Promise<void> {
  const sb = getSupabase();
  if (!sb) return Promise.resolve();
  feedPromise ??= (async () => {
    const [{ data: vids }, { data: chans }] = await Promise.all([
      sb.from("videos").select(VIDEO_SELECT).eq("status", "ready").eq("visibility", "public").order("published_at", { ascending: false }).limit(200),
      sb.from("channels").select("*").order("subscriber_count", { ascending: false }).limit(50),
    ]);
    addContent({ creators: ((chans ?? []) as ChannelRow[]).map(channelToCreator) });
    ingest((vids ?? []) as VideoRow[]);
  })().catch(() => {
    feedPromise = null;
  });
  return feedPromise;
}

/** Loads one video (including unlisted, or the owner's own non-public videos). */
export async function loadVideo(id: string): Promise<VideoRow | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.from("videos").select(VIDEO_SELECT).eq("id", id).maybeSingle();
  if (data) ingest([data as VideoRow]);
  return (data as VideoRow) ?? null;
}

/** Loads a channel by handle together with its public videos. */
export async function loadChannel(handle: string): Promise<Creator | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data: ch } = await sb.from("channels").select("*").eq("handle", handle).maybeSingle();
  if (!ch) return null;
  const creator = channelToCreator(ch as ChannelRow);
  addContent({ creators: [creator] });
  const { data: vids } = await sb.from("videos").select(VIDEO_SELECT).eq("channel_id", ch.id).eq("status", "ready").eq("visibility", "public").order("published_at", { ascending: false });
  ingest((vids ?? []) as VideoRow[]);
  return creator;
}

/** Records a view for a real video (security definer RPC; only increments). */
export async function recordView(videoId: string, watchedSec = 0) {
  const sb = getSupabase();
  if (!sb) return;
  await sb.rpc("record_view", { p_video: videoId, p_watched_sec: Math.round(watchedSec) });
}

/** fetch() with the signed-in user's access token, for our own API routes. */
export async function authedFetch(input: string, init: RequestInit = {}) {
  const sb = getSupabase();
  const token = sb ? (await sb.auth.getSession()).data.session?.access_token : undefined;
  return fetch(input, { ...init, headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" } });
}
