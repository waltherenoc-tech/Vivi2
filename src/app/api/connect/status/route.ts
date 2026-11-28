import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { PLATFORM_FEE_PERCENT, isStripeConfigured, stripe } from "@/lib/billing/stripe.server";
import { channelOfUser, creatorAccount } from "@/lib/server/creator.server";

/** GET: the creator's payout setup, membership settings and earnings (refreshed from Stripe). */
export async function GET(req: Request) {
  const admin = getAdmin();
  const enabled = Boolean(admin && isStripeConfigured());
  const userId = await getUserIdFromRequest(req);
  if (!admin || !userId) return NextResponse.json({ enabled, connected: false });
  const channel = await channelOfUser(admin, userId);
  if (!channel) return NextResponse.json({ enabled, connected: false });
  let acct = await creatorAccount(admin, channel.id);

  if (enabled && acct?.stripe_account_id) {
    try {
      const a = await stripe<{ charges_enabled: boolean; payouts_enabled: boolean }>(`/accounts/${acct.stripe_account_id}`);
      if (a.charges_enabled !== acct.charges_enabled || a.payouts_enabled !== acct.payouts_enabled) {
        await admin.from("creator_accounts").update({ charges_enabled: a.charges_enabled, payouts_enabled: a.payouts_enabled, updated_at: new Date().toISOString() }).eq("channel_id", channel.id);
        acct = { ...acct, charges_enabled: a.charges_enabled, payouts_enabled: a.payouts_enabled };
      }
    } catch (e) {
      console.error(e);
    }
  }

  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [{ count: members }, { data: tips }] = await Promise.all([
    admin.from("channel_memberships").select("user_id", { count: "exact", head: true }).eq("channel_id", channel.id).in("status", ["active", "trialing", "past_due"]),
    admin.from("tips").select("amount_cents, fee_cents, message, created_at, user:profiles(handle, name)").eq("channel_id", channel.id).order("created_at", { ascending: false }).limit(50),
  ]);
  const price = acct?.membership_price_cents ?? 499;
  const tipList = (tips ?? []) as unknown as { amount_cents: number; fee_cents: number; message: string | null; created_at: string; user: { handle: string; name: string } | null }[];
  const recent = tipList.filter((t) => t.created_at >= since);
  return NextResponse.json(
    {
      enabled,
      feePercent: PLATFORM_FEE_PERCENT,
      connected: Boolean(acct?.stripe_account_id),
      chargesEnabled: acct?.charges_enabled ?? false,
      payoutsEnabled: acct?.payouts_enabled ?? false,
      membership: { enabled: acct?.membership_enabled ?? false, priceCents: price, perks: acct?.membership_perks ?? "" },
      earnings: {
        members: members ?? 0,
        membershipMonthlyNetCents: Math.round((members ?? 0) * price * (1 - PLATFORM_FEE_PERCENT / 100)),
        tips30dNetCents: recent.reduce((n, t) => n + t.amount_cents - t.fee_cents, 0),
        tips30dCount: recent.length,
      },
      tips: tipList.slice(0, 20),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
