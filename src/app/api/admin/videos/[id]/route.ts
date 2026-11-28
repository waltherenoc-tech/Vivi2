import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth.server";

/** POST { removed: boolean }: take a video down or restore it. */
export async function POST(req: Request, ctx: RouteContext<"/api/admin/videos/[id]">) {
  const a = await requireAdmin(req);
  if (!a) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { id } = await ctx.params;
  const { removed } = (await req.json().catch(() => ({}))) as { removed?: boolean };
  if (typeof removed !== "boolean") return NextResponse.json({ error: "bad_request" }, { status: 400 });
  await a.admin.from("videos").update(removed ? { removed_at: new Date().toISOString(), removed_reason: "Removed by an admin" } : { removed_at: null, removed_reason: null }).eq("id", id);
  return NextResponse.json({ ok: true });
}
