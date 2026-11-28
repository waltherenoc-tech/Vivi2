import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth.server";

type Action = "dismiss" | "resolve" | "remove_video" | "delete_comment" | "ban_user";

/** POST { action, userId? }: act on a report. Removing or deleting also closes other open reports for the same item. */
export async function POST(req: Request, ctx: RouteContext<"/api/admin/reports/[id]">) {
  const a = await requireAdmin(req);
  if (!a) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { action?: Action; userId?: string };
  const db = a.admin;
  const { data: r } = await db.from("reports").select("id, video_id, comment_id, reason").eq("id", id).maybeSingle();
  if (!r) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const close = (status: "resolved" | "dismissed") =>
    r.video_id
      ? db.from("reports").update({ status }).eq("video_id", r.video_id).eq("status", "open")
      : db.from("reports").update({ status }).eq("comment_id", r.comment_id).eq("status", "open");

  switch (body.action) {
    case "dismiss":
      await db.from("reports").update({ status: "dismissed" }).eq("id", id);
      break;
    case "resolve":
      await db.from("reports").update({ status: "resolved" }).eq("id", id);
      break;
    case "remove_video":
      if (!r.video_id) return NextResponse.json({ error: "no_video" }, { status: 400 });
      await db.from("videos").update({ removed_at: new Date().toISOString(), removed_reason: r.reason }).eq("id", r.video_id);
      await close("resolved");
      break;
    case "delete_comment":
      if (!r.comment_id) return NextResponse.json({ error: "no_comment" }, { status: 400 });
      await close("resolved");
      await db.from("comments").delete().eq("id", r.comment_id);
      break;
    case "ban_user":
      if (!body.userId) return NextResponse.json({ error: "no_user" }, { status: 400 });
      await db.from("banned_users").upsert({ user_id: body.userId, reason: r.reason });
      await close("resolved");
      break;
    default:
      return NextResponse.json({ error: "bad_action" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
