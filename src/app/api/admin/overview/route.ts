import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth.server";

/** Headline numbers for the admin panel. */
export async function GET(req: Request) {
  const a = await requireAdmin(req);
  if (!a) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const db = a.admin;
  const [users, channels, videos, openReports, premium, banned] = await Promise.all([
    count(db.from("profiles").select("id", { count: "exact", head: true })),
    count(db.from("channels").select("id", { count: "exact", head: true })),
    count(db.from("videos").select("id", { count: "exact", head: true }).eq("status", "ready").is("removed_at", null)),
    count(db.from("reports").select("id", { count: "exact", head: true }).eq("status", "open")),
    count(db.from("premium_subscriptions").select("user_id", { count: "exact", head: true }).in("status", ["active", "trialing", "past_due"])),
    count(db.from("banned_users").select("user_id", { count: "exact", head: true })),
  ]);
  return NextResponse.json({ users, channels, videos, openReports, premium, banned }, { headers: { "Cache-Control": "no-store" } });
}
