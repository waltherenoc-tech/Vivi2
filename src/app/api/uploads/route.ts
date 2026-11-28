import { NextResponse } from "next/server";
import { activeProviderName, getStreamingProvider } from "@/lib/streaming/index.server";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";
import { channelOf } from "@/lib/server/videos.server";
import { CATEGORIES } from "@/lib/types";
import { isPremium, isStripeConfigured } from "@/lib/billing/stripe.server";
import { isBanned } from "@/lib/server/admin-auth.server";

/** Free accounts can publish this many uploads every 30 days; Premium is unlimited. */
export const FREE_UPLOADS_PER_30_DAYS = 5;

/** GET: which provider is connected. The UI uses this to decide between real and demo upload. */
export async function GET() {
  return NextResponse.json({ provider: getAdmin() ? activeProviderName() : "none" });
}

// Very small in-memory rate limit: 10 upload starts per user per hour per server instance.
const recent = new Map<string, number[]>();
function rateLimited(userId: string) {
  const now = Date.now();
  const list = (recent.get(userId) ?? []).filter((t) => now - t < 3_600_000);
  list.push(now);
  recent.set(userId, list);
  return list.length > 10;
}

interface Body {
  title?: unknown;
  membersOnly?: unknown;
  captions?: unknown;
  description?: unknown;
  category?: unknown;
  tags?: unknown;
  visibility?: unknown;
  madeForKids?: unknown;
  isShort?: unknown;
  draft?: unknown;
}

/** POST: create the video row and a direct-upload URL with the streaming provider. */
export async function POST(req: Request) {
  const provider = getStreamingProvider();
  const admin = getAdmin();
  if (!provider || !admin) return NextResponse.json({ error: "provider_not_configured" }, { status: 501 });

  const userId = await getUserIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (rateLimited(userId)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description = typeof body.description === "string" ? body.description : "";
  if (!title || title.length > 100) return NextResponse.json({ error: "invalid_title" }, { status: 400 });
  if (description.length > 5000) return NextResponse.json({ error: "invalid_description" }, { status: 400 });
  const categoryIdx = CATEGORIES.indexOf(body.category as (typeof CATEGORIES)[number]);
  const visibility = ["public", "unlisted", "private"].includes(body.visibility as string) ? (body.visibility as string) : "public";
  const tags = Array.isArray(body.tags)
    ? [...new Set(body.tags.filter((t): t is string => typeof t === "string").map((t) => t.trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 15)
    : [];

  const channelId = await channelOf(admin, userId);
  if (!channelId) return NextResponse.json({ error: "no_channel" }, { status: 400 });
  if (await isBanned(admin, userId)) return NextResponse.json({ error: "banned" }, { status: 403 });

  if (isStripeConfigured() && !(await isPremium(admin, userId))) {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const { count } = await admin.from("videos").select("id", { count: "exact", head: true }).eq("channel_id", channelId).eq("provider", provider.name).gte("created_at", since);
    if ((count ?? 0) >= FREE_UPLOADS_PER_30_DAYS) return NextResponse.json({ error: "upload_limit", limit: FREE_UPLOADS_PER_30_DAYS }, { status: 402 });
  }

  const { data: video, error } = await admin
    .from("videos")
    .insert({
      channel_id: channelId,
      title,
      description,
      category_id: categoryIdx >= 0 ? categoryIdx + 1 : null,
      visibility: body.draft ? "private" : visibility,
      made_for_kids: Boolean(body.madeForKids),
      is_short: Boolean(body.isShort),
      members_only: Boolean(body.membersOnly),
      status: "uploading",
      provider: provider.name,
    })
    .select("id")
    .single();
  if (error || !video) return NextResponse.json({ error: "db_error" }, { status: 500 });

  if (tags.length) await admin.from("video_tags").insert(tags.map((tag) => ({ video_id: video.id, tag })));

  try {
    const origin = req.headers.get("origin") ?? new URL(req.url).origin;
    const upload = await provider.createDirectUpload({ corsOrigin: origin, passthrough: video.id, captions: body.captions === "en" || body.captions === "es" ? body.captions : null });
    await admin.from("videos").update({ provider_upload_id: upload.uploadId }).eq("id", video.id);
    return NextResponse.json({ videoId: video.id, uploadUrl: upload.uploadUrl }, { status: 201 });
  } catch {
    await admin.from("videos").delete().eq("id", video.id);
    return NextResponse.json({ error: "provider_error" }, { status: 502 });
  }
}
