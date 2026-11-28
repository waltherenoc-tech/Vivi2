import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { isStripeConfigured, siteUrl, stripe } from "@/lib/billing/stripe.server";

/** POST: opens Stripe's billing page (change card, see invoices, cancel). */
export async function POST(req: Request) {
  const admin = getAdmin();
  if (!admin || !isStripeConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  const userId = await getUserIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: row } = await admin.from("premium_subscriptions").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
  if (!row?.stripe_customer_id) return NextResponse.json({ error: "no_subscription" }, { status: 404 });
  try {
    const s = await stripe<{ url: string }>("/billing_portal/sessions", { customer: row.stripe_customer_id, return_url: `${siteUrl(req)}/premium` });
    return NextResponse.json({ url: s.url });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "stripe_error" }, { status: 502 });
  }
}
