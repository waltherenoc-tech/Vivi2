import { NextResponse } from "next/server";
import { getStreamingProvider } from "@/lib/streaming/index.server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { channelOf } from "@/lib/server/videos.server";

/** DELETE: removes one of the caller's videos from the database and the streaming provider. */
export async function DELETE(req: Request, ctx: RouteContext<"/api/videos/[id]">) {
  const admin = getAdmin();
  if (!admin) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  const userId = await getUserIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const { data: video } = await admin.from("videos").select("id, channel_id, provider, provider_asset_id").eq("id", id).single();
  if (!video || video.channel_id !== (await channelOf(admin, userId))) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const provider = getStreamingProvider();
  if (provider && video.provider_asset_id) {
    try {
      await provider.deleteAsset(video.provider_asset_id);
    } catch {
      return NextResponse.json({ error: "provider_error" }, { status: 502 });
    }
  }
  await admin.from("videos").delete().eq("id", id);
  return NextResponse.json({ deleted: id });
}
