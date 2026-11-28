import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth.server";

/** GET ?q=: find channels by handle or name. */
export async function GET(req: Request) {
  const a = await requireAdmin(req);
  if (!a) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().replace(/[%,()]/g, "");
  let query = a.admin.from("channels").select("id, handle, name, avatar_url, verified, subscriber_count, owner_id, created_at").order("subscriber_count", { ascending: false }).limit(30);
  if (q) query = query.or(`handle.ilike.%${q}%,name.ilike.%${q}%`);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const ids = (data ?? []).map((c) => c.owner_id);
  const { data: bans } = ids.length ? await a.admin.from("banned_users").select("user_id").in("user_id", ids) : { data: [] };
  const banned = new Set((bans ?? []).map((b) => b.user_id));
  return NextResponse.json({ channels: (data ?? []).map((c) => ({ ...c, banned: banned.has(c.owner_id) })) }, { headers: { "Cache-Control": "no-store" } });
}
