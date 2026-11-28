import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth.server";

/** POST { verified?: boolean, banned?: boolean }: verify a creator, or ban/unban the channel owner. */
export async function POST(req: Request, ctx: RouteContext<"/api/admin/channels/[id]">) {
  const a = await requireAdmin(req);
  if (!a) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { verified?: boolean; banned?: boolean };
  const { data: ch } = await a.admin.from("channels").select("id, owner_id").eq("id", id).maybeSingle();
  if (!ch) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (typeof body.verified === "boolean") await a.admin.from("channels").update({ verified: body.verified }).eq("id", id);
  if (body.banned === true) await a.admin.from("banned_users").upsert({ user_id: ch.owner_id, reason: "Banned by an admin" });
  if (body.banned === false) await a.admin.from("banned_users").delete().eq("user_id", ch.owner_id);
  return NextResponse.json({ ok: true });
}
