import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { isPushConfigured } from "@/lib/server/push.server";

type Body = { subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }; endpoint?: string; lang?: string };

/** POST: save this device's push subscription. DELETE: remove it. */
export async function POST(req: Request) {
  const admin = getAdmin();
  const userId = await getUserIdFromRequest(req);
  if (!admin || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!isPushConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  const b = (await req.json().catch(() => ({}))) as Body;
  const s = b.subscription;
  if (!s?.endpoint?.startsWith("https://") || !s.keys?.p256dh || !s.keys.auth) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const { error } = await admin.from("push_subscriptions").upsert({ endpoint: s.endpoint, user_id: userId, p256dh: s.keys.p256dh, auth: s.keys.auth, lang: b.lang === "es" ? "es" : "en" });
  return error ? NextResponse.json({ error: "db_error" }, { status: 500 }) : NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const admin = getAdmin();
  const userId = await getUserIdFromRequest(req);
  if (!admin || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Body;
  if (b.endpoint) await admin.from("push_subscriptions").delete().eq("endpoint", b.endpoint).eq("user_id", userId);
  return NextResponse.json({ ok: true });
}
