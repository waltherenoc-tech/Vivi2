import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { isStripeConfigured, stripe } from "@/lib/billing/stripe.server";
import { channelOfUser, creatorAccount } from "@/lib/server/creator.server";

/** POST: a one-time link into the creator's Stripe Express dashboard (payouts, bank, tax forms). */
export async function POST(req: Request) {
  const admin = getAdmin();
  if (!admin || !isStripeConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  const userId = await getUserIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const channel = await channelOfUser(admin, userId);
  const acct = channel ? await creatorAccount(admin, channel.id) : null;
  if (!acct?.stripe_account_id) return NextResponse.json({ error: "not_connected" }, { status: 400 });
  try {
    const l = await stripe<{ url: string }>(`/accounts/${acct.stripe_account_id}/login_links`, {});
    return NextResponse.json({ url: l.url });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "stripe_error" }, { status: 502 });
  }
}
