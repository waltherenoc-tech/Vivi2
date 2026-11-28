"use client";

import { useEffect, useState } from "react";
import { BellRing, Loader2 } from "lucide-react";
import { tr, currentLang } from "@/lib/i18n";
import { authedFetch } from "@/lib/services/remote";
import { useSession } from "@/lib/store/session";
import { useToast } from "../ui/Toast";

type State = "unsupported" | "ios-install" | "off" | "on" | "blocked";

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function urlB64(key: string) {
  const pad = "=".repeat((4 - (key.length % 4)) % 4);
  const raw = atob((key + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** "Turn on push notifications" for this device. iPhone/iPad need the app on the Home Screen first. */
export function PushToggle({ compact = false }: { compact?: boolean }) {
  const { user, mode } = useSession();
  const toast = useToast();
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    let next: State;
    if (!supported) next = ios && !standalone ? "ios-install" : "unsupported";
    else if (Notification.permission === "denied") next = "blocked";
    else next = "off";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- feature detection on mount
    setState(next);
    if (supported && Notification.permission === "granted") {
      navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).then((s) => { if (s) setState("on"); });
    }
  }, []);

  if (!VAPID || mode !== "supabase" || !user || !state || state === "unsupported") return null;

  async function enable() {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "blocked" : "off"); return; }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(VAPID!) }));
      const r = await authedFetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON(), lang: currentLang() }) });
      if (!r.ok) throw new Error();
      setState("on");
      toast(tr("Push notifications are on for this device"));
    } catch {
      toast(tr("Couldn't turn on notifications. Try again."), { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
      if (sub) {
        await authedFetch("/api/push/subscribe", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  const hint =
    state === "ios-install" ? tr("On iPhone, add Vivi2 to your Home Screen (Share → Add to Home Screen) to get notifications.")
    : state === "blocked" ? tr("Notifications are blocked. Allow them for this site in your browser settings.")
    : null;

  return (
    <div className={compact ? "border-t border-steel px-4 py-3" : "rounded-[var(--radius-card)] bg-charcoal p-4 ring-1 ring-steel"}>
      <div className="flex items-center gap-3">
        <BellRing className="h-5 w-5 shrink-0 text-fog" />
        <p className="min-w-0 flex-1 text-[13px] leading-snug">{hint ?? (state === "on" ? tr("Push notifications are on for this device.") : tr("Get notified about lives, uploads and replies, even with the app closed."))}</p>
        {(state === "off" || state === "on") && (
          <button onClick={state === "on" ? disable : enable} disabled={busy} className={state === "on" ? "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-graphite px-3 text-xs font-semibold hover:bg-steel" : "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-lens px-3 text-xs font-semibold text-white"}>
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{state === "on" ? tr("Turn off") : tr("Turn on")}
          </button>
        )}
      </div>
    </div>
  );
}
