import { NextResponse } from "next/server";
import { verifyMuxSignature } from "@/lib/streaming/mux.server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { markVideoErrored, markVideoReady } from "@/lib/server/videos.server";
import { handleLiveEvent, saveLiveRecording } from "@/lib/server/live.server";

/**
 * Mux webhook: marks videos ready (or errored) even if the uploader closed the tab.
 * Configure in Mux → Settings → Webhooks with URL https://<your-domain>/api/webhooks/mux
 * and put the signing secret in MUX_WEBHOOK_SECRET.
 */
export async function POST(req: Request) {
  const admin = getAdmin();
  if (!admin || !process.env.MUX_WEBHOOK_SECRET) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  const raw = await req.text();
  if (!(await verifyMuxSignature(raw, req.headers.get("mux-signature")))) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }
  const event = JSON.parse(raw) as {
    type: string;
    data: { id: string; passthrough?: string; duration?: number; playback_ids?: { id: string }[]; live_stream_id?: string };
  };
  if (event.type.startsWith("video.live_stream.")) {
    await handleLiveEvent(admin, event.type, event.data.id);
    return NextResponse.json({ ok: true });
  }
  if (event.data.passthrough?.startsWith("live:")) {
    // A finished broadcast's recording: publish it on the channel as a regular video.
    if (event.type === "video.asset.ready" && event.data.playback_ids?.[0]) {
      await saveLiveRecording(admin, event.data.passthrough.slice(5), { assetId: event.data.id, playbackId: event.data.playback_ids[0].id, durationSec: event.data.duration });
    }
    return NextResponse.json({ ok: true });
  }
  const videoId = event.data.passthrough;
  if (!videoId) return NextResponse.json({ ignored: true });
  if (event.type === "video.asset.ready" && event.data.playback_ids?.[0]) {
    await markVideoReady(admin, videoId, { assetId: event.data.id, playbackId: event.data.playback_ids[0].id, durationSec: event.data.duration });
  } else if (event.type === "video.asset.errored") {
    await markVideoErrored(admin, videoId);
  } else if (event.type === "video.asset.created") {
    await admin.from("videos").update({ status: "processing", provider_asset_id: event.data.id }).eq("id", videoId).eq("status", "uploading");
  }
  return NextResponse.json({ ok: true });
}
