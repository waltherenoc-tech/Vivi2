/**
 * Sync of the viewer's library (subscriptions, likes, history, watch later, playlists,
 * comment likes) with Supabase. Only rows for real (uuid) content are stored remotely;
 * demo content stays in the browser.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Playlist } from "../types";

export interface RemoteLibrary {
  subscriptions: string[];
  liked: string[];
  disliked: string[];
  watchLater: string[];
  history: { videoId: string; watchedSec: number; at: number }[];
  playlists: Playlist[];
  likedComments: string[];
}

export async function pullLibrary(sb: SupabaseClient, uid: string): Promise<RemoteLibrary> {
  const [subs, likes, later, hist, pls, cl] = await Promise.all([
    sb.from("subscriptions").select("channel_id").eq("subscriber_id", uid),
    sb.from("likes").select("video_id, value").eq("user_id", uid),
    sb.from("watch_later").select("video_id, created_at").eq("user_id", uid).order("created_at", { ascending: false }),
    sb.from("watch_history").select("video_id, watched_sec, updated_at").eq("user_id", uid).order("updated_at", { ascending: false }).limit(200),
    sb.from("playlists").select("id, name, created_at, playlist_items(video_id, position)").eq("owner_id", uid).order("created_at", { ascending: false }),
    sb.from("comment_likes").select("comment_id").eq("user_id", uid),
  ]);
  return {
    subscriptions: (subs.data ?? []).map((r) => r.channel_id),
    liked: (likes.data ?? []).filter((r) => r.value === 1).map((r) => r.video_id),
    disliked: (likes.data ?? []).filter((r) => r.value === -1).map((r) => r.video_id),
    watchLater: (later.data ?? []).map((r) => r.video_id),
    history: (hist.data ?? []).map((r) => ({ videoId: r.video_id, watchedSec: r.watched_sec, at: new Date(r.updated_at).getTime() })),
    playlists: (pls.data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      createdAt: p.created_at,
      ownerId: "me",
      videoIds: [...((p.playlist_items as { video_id: string; position: number }[]) ?? [])].sort((a, b) => a.position - b.position).map((i) => i.video_id),
    })),
    likedComments: (cl.data ?? []).map((r) => r.comment_id),
  };
}

/** Fire-and-forget writes. Failures are logged; local state already reflects the change. */
export function pushOps(sb: SupabaseClient, uid: string) {
  const run = (p: PromiseLike<{ error: unknown }>) =>
    Promise.resolve(p).then(({ error }) => error && console.warn("[vivi2] sync failed", error));
  return {
    subscribe: (channelId: string, on: boolean) =>
      run(on ? sb.from("subscriptions").insert({ subscriber_id: uid, channel_id: channelId }) : sb.from("subscriptions").delete().eq("subscriber_id", uid).eq("channel_id", channelId)),
    like: (videoId: string, value: 1 | -1 | null) =>
      run(value === null ? sb.from("likes").delete().eq("user_id", uid).eq("video_id", videoId) : sb.from("likes").upsert({ user_id: uid, video_id: videoId, value })),
    later: (videoId: string, on: boolean) =>
      run(on ? sb.from("watch_later").upsert({ user_id: uid, video_id: videoId }) : sb.from("watch_later").delete().eq("user_id", uid).eq("video_id", videoId)),
    history: (videoId: string, watchedSec: number) =>
      run(sb.from("watch_history").upsert({ user_id: uid, video_id: videoId, watched_sec: Math.round(watchedSec), updated_at: new Date().toISOString() })),
    removeHistory: (videoId: string) => run(sb.from("watch_history").delete().eq("user_id", uid).eq("video_id", videoId)),
    clearHistory: () => run(sb.from("watch_history").delete().eq("user_id", uid)),
    createPlaylist: (id: string, name: string) => run(sb.from("playlists").insert({ id, owner_id: uid, name })),
    deletePlaylist: (id: string) => run(sb.from("playlists").delete().eq("id", id)),
    playlistItem: (playlistId: string, videoId: string, on: boolean) =>
      run(on ? sb.from("playlist_items").upsert({ playlist_id: playlistId, video_id: videoId, position: Date.now() % 2_000_000_000 }) : sb.from("playlist_items").delete().eq("playlist_id", playlistId).eq("video_id", videoId)),
    commentLike: (commentId: string, on: boolean) =>
      run(on ? sb.from("comment_likes").insert({ user_id: uid, comment_id: commentId }) : sb.from("comment_likes").delete().eq("user_id", uid).eq("comment_id", commentId)),
  };
}
