import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth.server";

/** GET ?status=open|resolved|dismissed: reports with what was reported and who reported it. */
export async function GET(req: Request) {
  const a = await requireAdmin(req);
  if (!a) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const status = new URL(req.url).searchParams.get("status") ?? "open";
  const { data, error } = await a.admin
    .from("reports")
    .select(
      "id, reason, status, created_at, video_id, comment_id," +
        " reporter:profiles!reports_reporter_id_fkey(handle, name)," +
        " video:videos(id, title, thumbnail_url, playback_id, removed_at, channel:channels(id, handle, name, owner_id))," +
        " comment:comments(id, body, user_id, video_id, author:profiles!comments_user_id_fkey(handle, name))",
    )
    .eq("status", status)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ reports: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
