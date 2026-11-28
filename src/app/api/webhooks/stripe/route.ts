import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdmin } from "@/lib/supabase/admin.server";
import { stripe, verifyStripeSignature } from "@/lib/billing/stripe.server";

interface Sub {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end: boolean;
  current_period_end?: number;
  items?: { data?: { current_period_end?: number; price?: { recurring?: { interval?: string } } }[] };
  metadata?: { user_id?: string; kind?: string; channel_id?: string };
}
interface Session {
  id: string;
  mode: "payment" | "subscription" | "setup";
  subscription?: string;
  client_reference_id?: string;
  amount_total?: number;
  payment_status?: string;
  metadata?: { kind?: string; user_id?: string; channel_id?: string; message?: string };
}

const periodEnd = (s: Sub) => {
  const end = s.current_period_end ?? s.items?.data?.[0]?.current_period_end;
  return end ? new Date(end * 1000).toISOString() : null;
};

/** Stripe → Vivi2: keeps Premium, channel memberships and tips in step with Stripe. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"))) return NextResponse.json({ error: "bad_signature" }, { status: 400 });
  const admin = getAdmin();
  if (!admin) return NextResponse.json({ error: "not_configured" }, { status: 501 });

  const event = JSON.parse(raw) as { type: string; data: { object: Record<string, unknown> } };
  let sub: Sub | null = null;
  let userId: string | undefined;

  if (event.type === "checkout.session.completed") {
    const s = event.data.object as unknown as Session;
    if (s.mode === "payment" && s.metadata?.kind === "tip") return recordTip(admin, s);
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

  if (sub.metadata?.kind === "membership") {
    if (!userId || !sub.metadata.channel_id) return NextResponse.json({ error: "missing_metadata" }, { status: 200 });
    if (event.type === "checkout.session.completed") {
      const { data: ch } = await admin.from("channels").select("owner_id").eq("id", sub.metadata.channel_id).maybeSingle();
      if (ch) await admin.from("notifications").insert({ user_id: ch.owner_id, actor_id: userId, kind: "member" }).then(() => {}, () => {});
    }
    const { error } = await admin.from("channel_memberships").upsert({
      user_id: userId,
      channel_id: sub.metadata.channel_id,
      stripe_subscription_id: sub.id,
      status: sub.status,
      cancel_at_period_end: sub.cancel_at_period_end,
      current_period_end: periodEnd(sub),
      updated_at: new Date().toISOString(),
    });
    return error ? NextResponse.json({ error: "db_error" }, { status: 500 }) : NextResponse.json({ ok: true });
  }

  // Vivi2 Premium
  if (!userId) {
    const { data } = await admin.from("premium_subscriptions").select("user_id").eq("stripe_customer_id", sub.customer).maybeSingle();
    userId = data?.user_id;
  }
  if (!userId) return NextResponse.json({ error: "unknown_customer" }, { status: 200 });
  const { error } = await admin.from("premium_subscriptions").upsert({
    user_id: userId,
    stripe_customer_id: sub.customer,
    stripe_subscription_id: sub.id,
    status: sub.status,
    plan: sub.items?.data?.[0]?.price?.recurring?.interval ?? null,
    cancel_at_period_end: sub.cancel_at_period_end,
    current_period_end: periodEnd(sub),
    updated_at: new Date().toISOString(),
  });
  if (error) return NextResponse.json({ error: "db_error" }, { status: 500 });
  // Invite & earn: the friend who invited this user gets a free month (once).
  if (event.type === "checkout.session.completed") await admin.rpc("reward_referral", { p_user: userId }).then(() => {}, () => {});
  return NextResponse.json({ ok: true });
}

async function recordTip(admin: SupabaseClient, s: Session) {
  if (s.payment_status !== "paid" || !s.metadata?.channel_id || !s.amount_total) return NextResponse.json({ ok: true });
  const fee = Math.round((s.amount_total * Number(process.env.PLATFORM_FEE_PERCENT ?? 15)) / 100);
  const { error } = await admin.from("tips").upsert(
    { channel_id: s.metadata.channel_id, user_id: s.metadata.user_id ?? null, amount_cents: s.amount_total, fee_cents: fee, message: s.metadata.message || null, stripe_session_id: s.id },
    { onConflict: "stripe_session_id" },
  );
  if (!error && s.metadata.user_id) {
    // Let the creator know.
    const { data: ch } = await admin.from("channels").select("owner_id").eq("id", s.metadata.channel_id).maybeSingle();
    if (ch) await admin.from("notifications").insert({ user_id: ch.owner_id, actor_id: s.metadata.user_id, kind: "tip" }).then(() => {}, () => {});
  }
  return error ? NextResponse.json({ error: "db_error" }, { status: 500 }) : NextResponse.json({ ok: true });
}
