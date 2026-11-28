import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { channelOfUser, creatorAccount } from "@/lib/server/creator.server";

/** POST { enabled, priceCents, perks }: the creator's membership offer. */
export async function POST(req: Request) {
  const admin = getAdmin();
  if (!admin) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  const userId = await getUserIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const channel = await channelOfUser(admin, userId);
  if (!channel) return NextResponse.json({ error: "no_channel" }, { status: 400 });
  const acct = await creatorAccount(admin, channel.id);
  const body = (await req.json().catch(() => ({}))) as { enabled?: boolean; priceCents?: number; perks?: string };
  const price = Math.round(Number(body.priceCents));
  if (!Number.isFinite(price) || price < 99 || price > 9999) return NextResponse.json({ error: "bad_price" }, { status: 400 });
  if (body.enabled && !acct?.charges_enabled) return NextResponse.json({ error: "payouts_not_ready" }, { status: 400 });
  await admin.from("creator_accounts").upsert({
    channel_id: channel.id,
    membership_enabled: Boolean(body.enabled),
    membership_price_cents: price,
    membership_perks: String(body.perks ?? "").slice(0, 500),
    updated_at: new Date().toISOString(),
  });
  return NextResponse.json({ ok: true });
}
