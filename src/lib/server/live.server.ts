import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Applies Mux live stream status changes and tells subscribers when a channel goes live. */
export async function handleLiveEvent(admin: SupabaseClient, type: string, muxStreamId: string) {
  const { data: row } = await admin.from("live_streams").select("channel_id, status").eq("mux_stream_id", muxStreamId).maybeSingle();
  if (!row) return;
  const now = new Date().toISOString();
  if (type === "video.live_stream.active") {
    if (row.status === "active") return;
    await admin.from("live_streams").update({ status: "active", started_at: now, viewer_peak: 0, updated_at: now }).eq("channel_id", row.channel_id);
    await notifySubscribers(admin, row.channel_id);
  } else if (type === "video.live_stream.idle" || type === "video.live_stream.disconnected") {
    // "disconnected" can be a short drop; Mux sends "idle" when the reconnect window ends.
    if (type === "video.live_stream.idle") await admin.from("live_streams").update({ status: "idle", updated_at: now }).eq("channel_id", row.channel_id);
  } else if (type === "video.live_stream.disabled") {
    await admin.from("live_streams").update({ status: "disabled", updated_at: now }).eq("channel_id", row.channel_id);
  } else if (type === "video.live_stream.enabled") {
    await admin.from("live_streams").update({ status: "idle", updated_at: now }).eq("channel_id", row.channel_id);
  }
}

async function notifySubscribers(admin: SupabaseClient, channelId: string) {
  const { data: ch } = await admin.from("channels").select("owner_id").eq("id", channelId).single();
  if (!ch) return;
  const { data: subs } = await admin.from("subscriptions").select("subscriber_id").eq("channel_id", channelId).limit(5000);
  const rows = (subs ?? []).map((s: { subscriber_id: string }) => ({ user_id: s.subscriber_id, kind: "live", actor_id: ch.owner_id }));
  for (let i = 0; i < rows.length; i += 500) await admin.from("notifications").insert(rows.slice(i, i + 500));
}

/** Stores a broadcast's recording as a regular public video on the channel. Idempotent. */
export async function saveLiveRecording(admin: SupabaseClient, channelId: string, a: { assetId: string; playbackId: string; durationSec?: number }) {
  const { data: dup } = await admin.from("videos").select("id").eq("provider_asset_id", a.assetId).maybeSingle();
  if (dup) return;
  const { data: live } = await admin.from("live_streams").select("title, started_at").eq("channel_id", channelId).maybeSingle();
  const when = new Date(live?.started_at ?? Date.now()).toISOString().slice(0, 10);
  const title = (live?.title || `Live · ${when}`).slice(0, 100);
  await admin.from("videos").insert({
    channel_id: channelId,
    title,
    description: "",
    status: "ready",
    visibility: "public",
    provider: "mux",
    provider_asset_id: a.assetId,
    playback_id: a.playbackId,
    duration_sec: a.durationSec ? Math.round(a.durationSec) : null,
    thumbnail_url: `https://image.mux.com/${a.playbackId}/thumbnail.webp?width=1280&time=5`,
    published_at: new Date().toISOString(),
  });
}
