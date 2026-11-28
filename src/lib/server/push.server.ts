import "server-only";
import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";

export const isPushConfigured = () => Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

let ready = false;
function init() {
  if (ready) return;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || `mailto:${process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hello@example.com"}`,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  ready = true;
}

export interface PushPayload { title: string; body: string; url: string; icon?: string; image?: string; tag?: string }

/** Sends a notification to every device of the given users; drops subscriptions that are gone. */
export async function sendPush(admin: SupabaseClient, userIds: string[], build: (lang: "en" | "es") => PushPayload) {
  if (!isPushConfigured() || userIds.length === 0) return 0;
  init();
  const { data } = await admin.from("push_subscriptions").select("endpoint, p256dh, auth, lang").in("user_id", userIds);
  const subs = (data ?? []) as { endpoint: string; p256dh: string; auth: string; lang: string }[];
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(build(s.lang === "es" ? "es" : "en")), { TTL: 60 * 60 * 24 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
        else console.error("push failed", code);
      }
    }),
  );
  return sent;
}
