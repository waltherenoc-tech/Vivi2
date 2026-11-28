import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { PLATFORM_FEE_PERCENT, PREMIUM_CURRENCY, customerFor, isStripeConfigured, siteUrl, stripe } from "@/lib/billing/stripe.server";
import { creatorAccount } from "@/lib/server/creator.server";

/** POST { channelId, amountCents, message?, videoId? }: one-time tip to a creator. */
export async function POST(req: Request) {
  const admin = getAdmin();
  if (!admin || !isStripeConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  const userId = await getUserIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { channelId?: string; amountCents?: number; message?: string; videoId?: string };
  const amount = Math.round(Number(body.amountCents));
  if (!Number.isFinite(amount) || amount < 100 || amount > 50000) return NextResponse.json({ error: "bad_amount" }, { status: 400 });
  const { data: ch } = await admin.from("channels").select("id, handle, name, owner_id").eq("id", body.channelId ?? "").maybeSingle();
  if (!ch) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (ch.owner_id === userId) return NextResponse.json({ error: "own_channel" }, { status: 400 });
  const acct = await creatorAccount(admin, ch.id);
  if (!acct?.stripe_account_id || !acct.charges_enabled) return NextResponse.json({ error: "not_offered" }, { status: 400 });
  const message = String(body.message ?? "").trim().slice(0, 200);
  const back = body.videoId && /^[0-9a-f-]{36}$/i.test(body.videoId) ? `/watch/${body.videoId}` : `/channel/${ch.handle}`;

  try {
    const customer = await customerFor(admin, userId);
    const site = siteUrl(req);
    const session = await stripe<{ url: string }>("/checkout/sessions", {
      mode: "payment",
      customer,
      client_reference_id: userId,
      metadata: { kind: "tip", user_id: userId, channel_id: ch.id, message },
      line_items: [{ quantity: 1, price_data: { currency: PREMIUM_CURRENCY, unit_amount: amount, product_data: { name: `Tip for ${ch.name}` } } }],
      payment_intent_data: { application_fee_amount: Math.round((amount * PLATFORM_FEE_PERCENT) / 100), transfer_data: { destination: acct.stripe_account_id } },
      success_url: `${site}${back}${back.includes("?") ? "&" : "?"}tipped=1`,
      cancel_url: `${site}${back}`,
    });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "stripe_error" }, { status: 502 });
  }
}
