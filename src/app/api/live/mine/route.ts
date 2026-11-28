import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { channelOfUser } from "@/lib/server/creator.server";
import { isBanned } from "@/lib/server/admin-auth.server";
import { LIVE_RTMP_URL, completeLiveStream, createLiveStream, resetLiveStreamKey } from "@/lib/streaming/mux.server";

const muxReady = () => Boolean(process.env.MUX_TOKEN_ID && process.env.MUX_TOKEN_SECRET);

type Row = { mux_stream_id: string | null; stream_key: string | null; playback_id: string | null; status: string; title: string; started_at: string | null };

function shape(row: Row | null, handle: string) {
  return {
    enabled: muxReady(),
    handle,
    stream: row?.mux_stream_id
      ? { status: row.status, title: row.title, startedAt: row.started_at, playbackId: row.playback_id, streamKey: row.stream_key, rtmpUrl: LIVE_RTMP_URL }
      : null,
  };
}

/** GET: the signed-in creator's live stream settings, including the secret stream key. */
export async function GET(req: Request) {
  const admin = getAdmin();
  const userId = await getUserIdFromRequest(req);
  if (!admin || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const channel = await channelOfUser(admin, userId);
  if (!channel) return NextResponse.json({ error: "no_channel" }, { status: 404 });
  const { data } = await admin.from("live_streams").select("mux_stream_id, stream_key, playback_id, status, title, started_at").eq("channel_id", channel.id).maybeSingle();
  return NextResponse.json(shape(data as Row | null, channel.handle), { headers: { "Cache-Control": "no-store" } });
}

/** POST { action: "create" | "reset_key" | "title" | "end", title? } */
export async function POST(req: Request) {
  const admin = getAdmin();
  const userId = await getUserIdFromRequest(req);
  if (!admin || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!muxReady()) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  if (await isBanned(admin, userId)) return NextResponse.json({ error: "banned" }, { status: 403 });
  const channel = await channelOfUser(admin, userId);
  if (!channel) return NextResponse.json({ error: "no_channel" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { action?: string; title?: unknown };
  const { data: existing } = await admin.from("live_streams").select("mux_stream_id, stream_key, playback_id, status, title, started_at").eq("channel_id", channel.id).maybeSingle();
  const row = existing as Row | null;
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 100) : undefined;

  try {
    if (body.action === "create") {
      if (!row?.mux_stream_id) {
        const s = await createLiveStream(channel.id);
        await admin.from("live_streams").upsert({ channel_id: channel.id, mux_stream_id: s.streamId, stream_key: s.streamKey, playback_id: s.playbackId, status: "idle", title: title ?? "" });
      }
    } else if (body.action === "reset_key" && row?.mux_stream_id) {
      const key = await resetLiveStreamKey(row.mux_stream_id);
      await admin.from("live_streams").update({ stream_key: key, updated_at: new Date().toISOString() }).eq("channel_id", channel.id);
    } else if (body.action === "title" && row && title !== undefined) {
      await admin.from("live_streams").update({ title, updated_at: new Date().toISOString() }).eq("channel_id", channel.id);
    } else if (body.action === "end" && row?.mux_stream_id) {
      await completeLiveStream(row.mux_stream_id);
      await admin.from("live_streams").update({ status: "idle", updated_at: new Date().toISOString() }).eq("channel_id", channel.id);
    } else {
      return NextResponse.json({ error: "bad_request" }, { status: 400 });
    }
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "mux_failed" }, { status: 502 });
  }
  const { data } = await admin.from("live_streams").select("mux_stream_id, stream_key, playback_id, status, title, started_at").eq("channel_id", channel.id).maybeSingle();
  return NextResponse.json(shape(data as Row | null, channel.handle));
}
