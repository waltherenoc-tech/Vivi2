"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Crown, HandHeart, Loader2 } from "lucide-react";
import { isNativeApp } from "@/lib/native";
import { tr } from "@/lib/i18n";
import { authedFetch } from "@/lib/services/remote";
import { useSession } from "@/lib/store/session";
import { money, useCreatorOffer } from "@/lib/useCreatorOffer";
import { cn } from "@/lib/format";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { useToast } from "../ui/Toast";

const ERR: Record<string, string> = {
  unauthorized: "Sign in to continue.",
  own_channel: "This is your own channel.",
  already_member: "You're already a member.",
  not_offered: "This creator isn't accepting payments right now.",
  not_configured: "Payments aren't set up on the server yet.",
};

async function goCheckout(path: string, body: object, toast: ReturnType<typeof useToast>) {
  const r = await authedFetch(path, { method: "POST", body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
  if (j.url) {
    window.location.href = j.url;
    return true;
  }
  toast(tr(ERR[j.error ?? ""] ?? "Couldn't reach the payment page. Try again in a moment."), { tone: "error" });
  return false;
}

/** "Join" (monthly membership) and "Tip" buttons for a creator. */
export function SupportButtons({ channelId, channelName, videoId, size = "md" }: { channelId: string; channelName: string; videoId?: string; size?: "sm" | "md" }) {
  const offer = useCreatorOffer(channelId);
  const { user, mode } = useSession();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);
  const router = useRouter();
  const signedIn = mode === "supabase" && Boolean(user);
  if (!offer.loaded || (!offer.tipsEnabled && !offer.membershipEnabled)) return null;
  // Store rules: no outside checkouts inside the native apps (members still show as members).
  if (isNativeApp() && !offer.isMember) return null;
  const h = size === "sm" ? "h-9 px-3.5" : "h-10 px-4";

  return (
    <>
      {offer.membershipEnabled &&
        (offer.isMember ? (
          <span className={cn("inline-flex items-center gap-2 rounded-full bg-graphite text-sm font-semibold", h)}><Crown className="h-4 w-4" />{tr("Member")}</span>
        ) : signedIn ? (
          <button
            disabled={busy}
            onClick={async () => { setBusy(true); if (!(await goCheckout("/api/memberships/checkout", { channelId }, toast))) setBusy(false); }}
            className={cn("bg-lens-soft inline-flex items-center gap-2 rounded-full text-sm font-semibold text-white", h)}
            title={offer.perks || undefined}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crown className="h-4 w-4" />}
            {tr("Join · {price}/mo", { price: money(offer.priceCents) })}
          </button>
        ) : (
          <Link href="/sign-in" className={cn("bg-lens-soft inline-flex items-center gap-2 rounded-full text-sm font-semibold text-white", h)}>
            <Crown className="h-4 w-4" />{tr("Join · {price}/mo", { price: money(offer.priceCents) })}
          </Link>
        ))}
      {offer.tipsEnabled && (
        <button onClick={() => (signedIn ? setTipOpen(true) : router.push("/sign-in"))} className={cn("inline-flex items-center gap-2 rounded-full border border-steel text-sm font-semibold hover:bg-graphite", h)}>
          <HandHeart className="h-4 w-4" />{tr("Tip")}
        </button>
      )}
      {tipOpen && <TipDialog channelId={channelId} channelName={channelName} videoId={videoId} onClose={() => setTipOpen(false)} />}
    </>
  );
}

const AMOUNTS = [200, 500, 1000, 2000];

function TipDialog({ channelId, channelName, videoId, onClose }: { channelId: string; channelName: string; videoId?: string; onClose: () => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState(500);
  const [custom, setCustom] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const cents = custom ? Math.round(parseFloat(custom) * 100) : amount;
  const valid = Number.isFinite(cents) && cents >= 100 && cents <= 50000;
  return (
    <Dialog
      open
      onClose={onClose}
      title={tr("Tip {name}", { name: channelName })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{tr("Cancel")}</Button>
          <Button
            variant="primary"
            disabled={!valid || busy}
            onClick={async () => { setBusy(true); if (!(await goCheckout("/api/tips/checkout", { channelId, amountCents: cents, message, videoId }, toast))) setBusy(false); }}
          >
            {busy ? tr("Opening…") : valid ? tr("Send {amount}", { amount: money(cents) }) : tr("Send")}
          </Button>
        </>
      }
    >
      <p className="text-sm text-fog">{tr("Most of your tip goes straight to the creator.")}</p>
      <div className="mt-4 grid grid-cols-4 gap-2">
        {AMOUNTS.map((a) => (
          <button key={a} onClick={() => { setAmount(a); setCustom(""); }} className={cn("h-11 rounded-xl text-sm font-bold", !custom && amount === a ? "bg-volt text-volt-ink" : "bg-graphite")}>{money(a)}</button>
        ))}
      </div>
      <label className="mt-3 flex h-11 items-center gap-2 rounded-xl border border-steel px-3 text-sm">
        <span className="text-fog">$</span>
        <input inputMode="decimal" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^0-9.]/g, ""))} placeholder={tr("Other amount")} className="flex-1 bg-transparent outline-none" />
      </label>
      {custom && !valid && <p className="mt-1.5 text-xs text-danger">{tr("Tips can be from $1 to $500.")}</p>}
      <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={200} rows={2} placeholder={tr("Add a message (optional)")} className="mt-3 w-full resize-none rounded-xl border border-steel bg-charcoal px-3 py-2.5 text-sm outline-none focus:border-paper" />
    </Dialog>
  );
}
