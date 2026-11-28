import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { isStripeConfigured, siteUrl, stripe } from "@/lib/billing/stripe.server";
import { channelOfUser, creatorAccount } from "@/lib/server/creator.server";

/** POST: creates (once) the creator's Stripe Express account and returns the onboarding link. */
export async function POST(req: Request) {
  const admin = getAdmin();
  if (!admin || !isStripeConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  const userId = await getUserIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const channel = await channelOfUser(admin, userId);
  if (!channel) return NextResponse.json({ error: "no_channel" }, { status: 400 });
  try {
    let acct = (await creatorAccount(admin, channel.id))?.stripe_account_id;
    if (!acct) {
      const { data: u } = await admin.auth.admin.getUserById(userId);
      const created = await stripe<{ id: string }>("/accounts", {
        type: "express",
        email: u.user?.email,
        capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
        business_profile: { product_description: `Vivi2 creator: ${channel.name}`, url: `${siteUrl(req)}/channel/${channel.handle}` },
        metadata: { channel_id: channel.id, user_id: userId },
      });
      acct = created.id;
      await admin.from("creator_accounts").upsert({ channel_id: channel.id, stripe_account_id: acct, updated_at: new Date().toISOString() });
    }
    const link = await stripe<{ url: string }>("/account_links", {
      account: acct,
      type: "account_onboarding",
      refresh_url: `${siteUrl(req)}/studio?tab=earnings&onboarding=retry`,
      return_url: `${siteUrl(req)}/studio?tab=earnings&onboarding=done`,
    });
    return NextResponse.json({ url: link.url });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "stripe_error" }, { status: 502 });
  }
}
