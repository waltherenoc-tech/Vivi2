import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { stripe, verifyStripeSignature } from "@/lib/billing/stripe.server";

interface Sub {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end: boolean;
  current_period_end?: number;
  items?: { data?: { current_period_end?: number; price?: { recurring?: { interval?: string } } }[] };
  metadata?: { user_id?: string };
}

/** Stripe → Vivi2: keeps public.premium_subscriptions in step with the customer's subscription. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"))) return NextResponse.json({ error: "bad_signature" }, { status: 400 });
  const admin = getAdmin();
  if (!admin) return NextResponse.json({ error: "not_configured" }, { status: 501 });

  const event = JSON.parse(raw) as { type: string; data: { object: Record<string, unknown> } };
  let sub: Sub | null = null;
  let userId: string | undefined;

  if (event.type === "checkout.session.completed") {
    const s = event.data.object as { subscription?: string; client_reference_id?: string };
    if (s.subscription) sub = await stripe<Sub>(`/subscriptions/${s.subscription}`);
    userId = s.client_reference_id;
  } else if (event.type.startsWith("customer.subscription.")) {
    // Re-read so out-of-order events can't leave an old status behind.
    const id = (event.data.object as { id: string }).id;
    sub = await stripe<Sub>(`/subscriptions/${id}`).catch(() => event.data.object as unknown as Sub);
  } else {
    return NextResponse.json({ ignored: event.type });
  }
  if (!sub) return NextResponse.json({ ok: true });

  userId ??= sub.metadata?.user_id;
  if (!userId) {
    const { data } = await admin.from("premium_subscriptions").select("user_id").eq("stripe_customer_id", sub.customer).maybeSingle();
    userId = data?.user_id;
  }
  if (!userId) return NextResponse.json({ error: "unknown_customer" }, { status: 200 });

  const end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  const { error } = await admin.from("premium_subscriptions").upsert({
    user_id: userId,
    stripe_customer_id: sub.customer,
    stripe_subscription_id: sub.id,
    status: sub.status,
    plan: sub.items?.data?.[0]?.price?.recurring?.interval ?? null,
    cancel_at_period_end: sub.cancel_at_period_end,
    current_period_end: end ? new Date(end * 1000).toISOString() : null,
    updated_at: new Date().toISOString(),
  });
  if (error) return NextResponse.json({ error: "db_error" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
