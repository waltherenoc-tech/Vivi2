import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getAdmin } from "@/lib/supabase/admin.server";
import { sendPush } from "@/lib/server/push.server";

/**
 * Supabase Database Webhook → push notification.
 * In Supabase: Database → Webhooks → new webhook on table "notifications", event INSERT,
 * type HTTP POST to https://<your-domain>/api/webhooks/notifications with header
 * x-vivi2-secret: <NOTIFY_WEBHOOK_SECRET>.
 */
type Rec = { user_id: string; kind: string; actor_id: string | null; video_id: string | null };

const T = {
  en: {
    upload: (w: string, t: string) => `${w} uploaded: ${t}`,
    live: (w: string) => `${w} is live now`,
    post: (w: string) => `${w} shared a new community post`,
    subscriber: (w: string) => `${w} subscribed to your channel`,
    reply: (w: string) => `${w} replied to your comment`,
    comment: (w: string) => `${w} commented on your video`,
    tip: (w: string) => `${w} sent you a tip`,
    member: (w: string) => `${w} joined your membership`,
    referral: (w: string) => `${w} went Premium with your invite. You got a free month!`,
    other: () => "New activity on Vivi2",
  },
  es: {
    upload: (w: string, t: string) => `${w} subió: ${t}`,
    live: (w: string) => `${w} está en vivo ahora`,
    post: (w: string) => `${w} compartió una nueva publicación`,
    subscriber: (w: string) => `${w} se suscribió a tu canal`,
    reply: (w: string) => `${w} respondió a tu comentario`,
    comment: (w: string) => `${w} comentó en tu video`,
    tip: (w: string) => `${w} te envió una propina`,
    member: (w: string) => `${w} se unió a tu membresía`,
    referral: (w: string) => `${w} se hizo Premium con tu invitación. ¡Ganaste un mes gratis!`,
    other: () => "Nueva actividad en Vivi2",
  },
};

function secretOk(got: string | null) {
  const want = process.env.NOTIFY_WEBHOOK_SECRET;
  if (!want || !got) return false;
  const a = Buffer.from(got), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const admin = getAdmin();
  if (!admin) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  if (!secretOk(req.headers.get("x-vivi2-secret"))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { type?: string; table?: string; record?: Rec } | null;
  const r = body?.record;
  if (body?.type !== "INSERT" || body.table !== "notifications" || !r?.user_id) return NextResponse.json({ ignored: true });

  const [{ data: actor }, { data: video }] = await Promise.all([
    r.actor_id ? admin.from("profiles").select("name, handle, avatar_url").eq("id", r.actor_id).maybeSingle() : Promise.resolve({ data: null }),
    r.video_id ? admin.from("videos").select("title, thumbnail_url").eq("id", r.video_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const who = actor?.name ?? "Vivi2";
  const url =
    r.kind === "live" && actor ? `/live/${actor.handle}`
    : r.kind === "post" && actor ? `/channel/${actor.handle}?tab=community`
    : r.kind === "referral" ? "/invite"
    : r.video_id ? `/watch/${r.video_id}`
    : actor ? `/channel/${actor.handle}` : "/";

  const sent = await sendPush(admin, [r.user_id], (lang) => {
    const t = T[lang];
    const k = r.kind as keyof typeof t;
    const text = k === "upload" ? t.upload(who, video?.title ?? "") : k in t ? (t[k] as (w: string) => string)(who) : t.other();
    return { title: "Vivi2", body: text, url, icon: actor?.avatar_url ?? undefined, image: video?.thumbnail_url ?? undefined, tag: `${r.kind}:${r.video_id ?? r.actor_id ?? ""}` };
  });
  return NextResponse.json({ ok: true, sent });
}
