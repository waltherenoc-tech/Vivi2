import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { PLANS, PREMIUM_CURRENCY, type PlanKey, customerFor, isPremium, isStripeConfigured, siteUrl, stripe } from "@/lib/billing/stripe.server";

/** POST { plan: "monthly" | "yearly" }: starts Stripe Checkout for Vivi2 Premium and returns its URL. */
export async function POST(req: Request) {
  const admin = getAdmin();
  if (!admin || !isStripeConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  const userId = await getUserIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { plan?: string };
  const planKey: PlanKey = body.plan === "yearly" ? "yearly" : "monthly";
  const plan = PLANS[planKey];
  if (await isPremium(admin, userId)) return NextResponse.json({ error: "already_premium" }, { status: 409 });

  try {
    const customer = await customerFor(admin, userId);
    const site = siteUrl(req);
    const priceId = process.env[plan.priceEnv] ?? (planKey === "monthly" ? process.env.STRIPE_PRICE_ID : undefined);
    const session = await stripe<{ url: string }>("/checkout/sessions", {
      mode: "subscription",
      customer,
      client_reference_id: userId,
      line_items: [
        priceId
          ? { price: priceId, quantity: 1 }
          : {
              quantity: 1,
              price_data: {
                currency: PREMIUM_CURRENCY,
                unit_amount: plan.cents,
                recurring: { interval: plan.interval },
                product_data: { name: planKey === "yearly" ? "Vivi2 Premium (yearly)" : "Vivi2 Premium (monthly)", description: "Downloads to watch offline, unlimited uploads and a Premium badge." },
              },
            },
      ],
      subscription_data: { metadata: { user_id: userId, plan: planKey } },
      allow_promotion_codes: true,
      success_url: `${site}/premium?status=success`,
      cancel_url: `${site}/premium?status=cancelled`,
    });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "stripe_error" }, { status: 502 });
  }
}
