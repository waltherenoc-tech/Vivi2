import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Vivi2 Premium plans. Shown in the UI and charged by Stripe Checkout. */
export const PREMIUM_CURRENCY = "usd";
export const PLANS = {
  monthly: { cents: 599, interval: "month", priceEnv: "STRIPE_PRICE_ID_MONTHLY" },
  yearly: { cents: 5999, interval: "year", priceEnv: "STRIPE_PRICE_ID_YEARLY" },
} as const;
export type PlanKey = keyof typeof PLANS;

/** Share of creator memberships and tips that Vivi2 keeps. */
export const PLATFORM_FEE_PERCENT = Number(process.env.PLATFORM_FEE_PERCENT ?? 15);

const API = "https://api.stripe.com/v1";

export function isStripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

/** Encodes nested objects the way Stripe expects: a[b][0][c]=v */
function form(obj: Record<string, unknown>, prefix = "", out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((item, i) => (typeof item === "object" ? form(item as Record<string, unknown>, `${key}[${i}]`, out) : out.append(`${key}[${i}]`, String(item))));
    else if (typeof v === "object") form(v as Record<string, unknown>, key, out);
    else out.append(key, String(v));
  }
  return out;
}

export async function stripe<T>(path: string, body?: Record<string, unknown>, method = body ? "POST" : "GET"): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: body ? form(body) : undefined,
    cache: "no-store",
  });
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(`Stripe ${path}: ${json.error?.message ?? res.status}`);
  return json;
}

/** Verifies the Stripe-Signature header (t=…,v1=…) against STRIPE_WEBHOOK_SECRET. */
export function verifyStripeSignature(raw: string, header: string | null): boolean {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = header.split(",").map((kv) => kv.split("=") as [string, string]);
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex"));
  return sigs.some((s) => {
    const b = Buffer.from(s);
    return b.length === expected.length && timingSafeEqual(b, expected);
  });
}

export async function isPremium(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await admin.rpc("is_premium", { p_user: userId });
  return data === true;
}

/** Returns the Stripe customer for a user, creating and remembering it if needed. */
export async function customerFor(admin: SupabaseClient, userId: string): Promise<string> {
  const { data: row } = await admin.from("premium_subscriptions").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
  if (row?.stripe_customer_id) return row.stripe_customer_id;
  const { data: u } = await admin.auth.admin.getUserById(userId);
  const c = await stripe<{ id: string }>("/customers", { email: u.user?.email, metadata: { user_id: userId } });
  await admin.from("premium_subscriptions").upsert({ user_id: userId, stripe_customer_id: c.id, updated_at: new Date().toISOString() });
  return c.id;
}

export function siteUrl(req: Request) {
  return process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? new URL(req.url).origin;
}
