import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Marks a video as ready once the streaming provider finished encoding. Idempotent. */
export async function markVideoReady(
  admin: SupabaseClient,
  videoId: string,
  data: { assetId: string; playbackId: string; durationSec?: number },
) {
  const { data: row } = await admin.from("videos").select("thumbnail_url, status").eq("id", videoId).single();
  if (!row || row.status === "ready") return;
  await admin
    .from("videos")
    .update({
      status: "ready",
      provider_asset_id: data.assetId,
      playback_id: data.playbackId,
      duration_sec: data.durationSec ? Math.round(data.durationSec) : null,
      thumbnail_url: row.thumbnail_url ?? `https://image.mux.com/${data.playbackId}/thumbnail.webp?width=1280&time=2`,
    })
    .eq("id", videoId);
}

export async function markVideoErrored(admin: SupabaseClient, videoId: string) {
  await admin.from("videos").update({ status: "errored" }).eq("id", videoId).neq("status", "ready");
}

/** Returns the channel id the user owns, or null. */
export async function channelOf(admin: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await admin.from("channels").select("id").eq("owner_id", userId).single();
  return data?.id ?? null;
}
