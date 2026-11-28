import { NextResponse } from "next/server";
import { getStreamingProvider } from "@/lib/streaming/index.server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { channelOf, markVideoErrored, markVideoReady } from "@/lib/server/videos.server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** GET: processing status of one of the caller's videos. Also syncs the row when the provider is done. */
export async function GET(req: Request, ctx: RouteContext<"/api/uploads/[id]">) {
  const provider = getStreamingProvider();
  const admin = getAdmin();
  if (!provider || !admin) return NextResponse.json({ error: "provider_not_configured" }, { status: 501 });
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  const userId = await getUserIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data: video } = await admin.from("videos").select("id, channel_id, status, provider_upload_id, playback_id").eq("id", id).single();
  if (!video || video.channel_id !== (await channelOf(admin, userId))) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (video.status === "ready") return NextResponse.json({ stage: "ready", playbackId: video.playback_id, videoId: id });
  if (video.status === "errored") return NextResponse.json({ stage: "errored", message: "Processing failed" });
  if (!video.provider_upload_id) return NextResponse.json({ stage: "waiting" });

  try {
    const state = await provider.getUploadState(video.provider_upload_id);
    if (state.stage === "ready") {
      await markVideoReady(admin, id, state);
      return NextResponse.json({ stage: "ready", playbackId: state.playbackId, videoId: id });
    }
    if (state.stage === "errored") {
      await markVideoErrored(admin, id);
      return NextResponse.json(state);
    }
    if (state.stage === "processing" && video.status !== "processing") {
      await admin.from("videos").update({ status: "processing", provider_asset_id: state.assetId }).eq("id", id);
    }
    return NextResponse.json({ stage: state.stage });
  } catch {
    return NextResponse.json({ error: "provider_error" }, { status: 502 });
  }
}
