import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { PLATFORM_FEE_PERCENT, PREMIUM_CURRENCY, customerFor, isStripeConfigured, siteUrl, stripe } from "@/lib/billing/stripe.server";
import { creatorAccount } from "@/lib/server/creator.server";

/** POST { channelId }: Stripe Checkout for a monthly channel membership (money goes to the creator). */
export async function POST(req: Request) {
  const admin = getAdmin();
  if (!admin || !isStripeConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  const userId = await getUserIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { channelId } = (await req.json().catch(() => ({}))) as { channelId?: string };
  const { data: ch } = await admin.from("channels").select("id, handle, name, owner_id").eq("id", channelId ?? "").maybeSingle();
  if (!ch) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (ch.owner_id === userId) return NextResponse.json({ error: "own_channel" }, { status: 400 });
  const acct = await creatorAccount(admin, ch.id);
  if (!acct?.stripe_account_id || !acct.charges_enabled || !acct.membership_enabled) return NextResponse.json({ error: "not_offered" }, { status: 400 });
  const { data: existing } = await admin.from("channel_memberships").select("status").eq("user_id", userId).eq("channel_id", ch.id).maybeSingle();
  if (existing && ["active", "trialing", "past_due"].includes(existing.status)) return NextResponse.json({ error: "already_member" }, { status: 409 });

  try {
    const customer = await customerFor(admin, userId);
    const site = siteUrl(req);
    const meta = { kind: "membership", user_id: userId, channel_id: ch.id };
    const session = await stripe<{ url: string }>("/checkout/sessions", {
      mode: "subscription",
      customer,
      client_reference_id: userId,
      metadata: meta,
      line_items: [{ quantity: 1, price_data: { currency: PREMIUM_CURRENCY, unit_amount: acct.membership_price_cents, recurring: { interval: "month" }, product_data: { name: `Membership: ${ch.name}` } } }],
      subscription_data: { metadata: meta, application_fee_percent: PLATFORM_FEE_PERCENT, transfer_data: { destination: acct.stripe_account_id } },
      success_url: `${site}/channel/${ch.handle}?joined=1`,
      cancel_url: `${site}/channel/${ch.handle}`,
    });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "stripe_error" }, { status: 502 });
  }
}
