import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { ensureMp4, isMuxConfigured } from "@/lib/streaming/mux.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { isPremium, isStripeConfigured } from "@/lib/billing/stripe.server";

/**
 * GET: the MP4 the app saves for offline viewing inside Vivi2.
 * { state: "ready", url, bytes } | { state: "preparing" } | { error }
 * Only public or unlisted, ready, Mux-hosted videos can be saved.
 * Once Stripe is configured, downloads are a Vivi2 Premium feature.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/videos/[id]/download">) {
  const { id } = await ctx.params;
  const admin = getAdmin();
  if (!admin || !isMuxConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  if (isStripeConfigured()) {
    const userId = await getUserIdFromRequest(req);
    if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    if (!(await isPremium(admin, userId))) return NextResponse.json({ error: "premium_required" }, { status: 402 });
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const { data: v } = await admin
    .from("videos")
    .select("provider, provider_asset_id, playback_id, status, visibility")
    .eq("id", id)
    .maybeSingle();
  if (!v || v.status !== "ready" || v.visibility === "private") return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (v.provider !== "mux" || !v.provider_asset_id || !v.playback_id) return NextResponse.json({ error: "not_downloadable" }, { status: 400 });

  try {
    const r = await ensureMp4(v.provider_asset_id);
    if (r.state === "ready")
      return NextResponse.json({ state: "ready", url: `https://stream.mux.com/${v.playback_id}/${r.file}`, bytes: r.bytes ?? null });
    if (r.state === "unavailable") return NextResponse.json({ error: "not_downloadable" }, { status: 400 });
    return NextResponse.json({ state: "preparing" }, { headers: { "Retry-After": "5" } });
  } catch {
    return NextResponse.json({ error: "provider_error" }, { status: 502 });
  }
}
