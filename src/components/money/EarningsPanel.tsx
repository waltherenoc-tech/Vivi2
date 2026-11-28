"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgeDollarSign, Crown, ExternalLink, HandHeart, Loader2, Users, Wallet } from "lucide-react";
import { tr } from "@/lib/i18n";
import { authedFetch } from "@/lib/services/remote";
import { money } from "@/lib/useCreatorOffer";
import { timeAgo } from "@/lib/format";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";

interface Status {
  enabled: boolean;
  feePercent: number;
  connected: boolean;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  membership: { enabled: boolean; priceCents: number; perks: string };
  earnings: { members: number; membershipMonthlyNetCents: number; tips30dNetCents: number; tips30dCount: number };
  tips: { amount_cents: number; fee_cents: number; message: string | null; created_at: string; user: { handle: string; name: string } | null }[];
}

const card = "rounded-[var(--radius-card)] bg-charcoal p-5 ring-1 ring-steel";
const primary = "inline-flex h-10 items-center gap-2 rounded-full bg-volt px-5 text-sm font-semibold text-volt-ink disabled:opacity-60";

/** Studio → Earnings: payout setup (Stripe Connect), membership offer, members and tips. */
export function EarningsPanel() {
  const toast = useToast();
  const [s, setS] = useState<Status | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [price, setPrice] = useState("4.99");
  const [perks, setPerks] = useState("");
  const [on, setOn] = useState(false);

  const load = useCallback(async () => {
    const r = await authedFetch("/api/connect/status", { cache: "no-store" });
    const j = (await r.json()) as Status;
    setS(j);
    if (j.membership) {
      setPrice((j.membership.priceCents / 100).toFixed(2));
      setPerks(j.membership.perks);
      setOn(j.membership.enabled);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    load().catch(() => setS({ enabled: false } as Status));
  }, [load]);

  async function open(path: string, key: string) {
    setBusy(key);
    const r = await authedFetch(path, { method: "POST" });
    const j = (await r.json().catch(() => ({}))) as { url?: string };
    if (j.url) return void (window.location.href = j.url);
    setBusy(null);
    toast(tr("Couldn't reach the payment page. Try again in a moment."), { tone: "error" });
  }

  async function save() {
    const cents = Math.round(parseFloat(price) * 100);
    if (!Number.isFinite(cents) || cents < 99 || cents > 9999) return toast(tr("Pick a price from $0.99 to $99.99."), { tone: "error" });
    setBusy("save");
    const r = await authedFetch("/api/connect/membership", { method: "POST", body: JSON.stringify({ enabled: on, priceCents: cents, perks }) });
    setBusy(null);
    if (!r.ok) return toast(tr("Couldn't save. Try again."), { tone: "error" });
    toast(tr("Changes saved"));
    load();
  }

  if (!s) return <Skeleton className="h-48 w-full" />;
  if (!s.enabled) return <div className={card}><p className="font-semibold">{tr("Payments coming soon")}</p><p className="mt-1 text-sm text-fog">{tr("Payments aren't set up on the server yet.")}</p></div>;

  if (!s.chargesEnabled)
    return (
      <div className={card}>
        <Wallet className="h-8 w-8" />
        <h2 className="mt-3 font-display text-xl font-bold">{tr("Get paid by your audience")}</h2>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-fog">
          {tr("Turn on monthly memberships and tips. Stripe pays you straight to your bank; Vivi2 keeps {fee}% to run the platform.", { fee: s.feePercent })}
        </p>
        <ul className="mt-4 space-y-1.5 text-sm">
          <li className="flex items-center gap-2"><Crown className="h-4 w-4" />{tr("Memberships with members-only videos")}</li>
          <li className="flex items-center gap-2"><HandHeart className="h-4 w-4" />{tr("Tips on your channel and videos")}</li>
          <li className="flex items-center gap-2"><BadgeDollarSign className="h-4 w-4" />{tr("Payouts to your bank account")}</li>
        </ul>
        <button disabled={!!busy} onClick={() => open("/api/connect/onboard", "onboard")} className={`${primary} mt-5`}>
          {busy === "onboard" && <Loader2 className="h-4 w-4 animate-spin" />}
          {s.connected ? tr("Finish setting up payouts") : tr("Set up payouts")}
        </button>
        <p className="mt-3 text-xs text-mist">{tr("Stripe asks for your name, date of birth, the last 4 of your SSN and your bank account. It takes about 5 minutes.")}</p>
      </div>
    );

  const e = s.earnings;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className={card}><p className="flex items-center gap-2 text-sm text-fog"><Users className="h-4 w-4" />{tr("Members")}</p><p className="mt-2 font-display text-3xl font-extrabold">{e.members}</p></div>
        <div className={card}><p className="flex items-center gap-2 text-sm text-fog"><Crown className="h-4 w-4" />{tr("Memberships per month")}</p><p className="mt-2 font-display text-3xl font-extrabold">{money(e.membershipMonthlyNetCents)}</p><p className="text-xs text-mist">{tr("After the {fee}% platform fee", { fee: s.feePercent })}</p></div>
        <div className={card}><p className="flex items-center gap-2 text-sm text-fog"><HandHeart className="h-4 w-4" />{tr("Tips, last 30 days")}</p><p className="mt-2 font-display text-3xl font-extrabold">{money(e.tips30dNetCents)}</p><p className="text-xs text-mist">{e.tips30dCount === 1 ? tr("1 tip") : tr("{n} tips", { n: e.tips30dCount })}</p></div>
      </div>

      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold">{tr("Membership")}</h2>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={on} onChange={(ev) => setOn(ev.target.checked)} className="h-4 w-4 accent-[var(--color-volt)]" />
            {tr("Offer memberships")}
          </label>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-[180px_1fr]">
          <label className="block text-sm">
            <span className="font-semibold">{tr("Monthly price")}</span>
            <span className="mt-1.5 flex h-11 items-center gap-1 rounded-xl border border-steel px-3"><span className="text-fog">$</span><input inputMode="decimal" value={price} onChange={(ev) => setPrice(ev.target.value.replace(/[^0-9.]/g, ""))} className="w-full bg-transparent outline-none" /></span>
          </label>
          <label className="block text-sm">
            <span className="font-semibold">{tr("What members get")}</span>
            <textarea value={perks} onChange={(ev) => setPerks(ev.target.value)} maxLength={500} rows={2} placeholder={tr("Members-only videos, early access, shout-outs…")} className="mt-1.5 w-full resize-none rounded-xl border border-steel bg-charcoal px-3 py-2.5 outline-none focus:border-paper" />
          </label>
        </div>
        <p className="mt-2 text-xs text-mist">{tr("Mark any upload as Members only to make it exclusive.")}</p>
        <button disabled={!!busy} onClick={save} className={`${primary} mt-4`}>{busy === "save" && <Loader2 className="h-4 w-4 animate-spin" />}{tr("Save changes")}</button>
      </div>

      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold">{tr("Recent tips")}</h2>
          <button disabled={!!busy} onClick={() => open("/api/connect/dashboard", "dash")} className="inline-flex h-9 items-center gap-2 rounded-full border border-steel px-4 text-sm font-semibold">
            {busy === "dash" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}{tr("Payouts and bank")}
          </button>
        </div>
        {s.tips.length === 0 ? (
          <p className="mt-3 text-sm text-fog">{tr("Tips you receive show up here.")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-steel">
            {s.tips.map((t, i) => (
              <li key={i} className="flex items-start justify-between gap-3 py-3 text-sm">
                <span className="min-w-0">
                  <span className="font-semibold">@{t.user?.handle ?? "?"}</span>
                  {t.message && <span className="block text-fog">{t.message}</span>}
                  <span className="block text-xs text-mist" suppressHydrationWarning>{timeAgo(t.created_at)}</span>
                </span>
                <span className="shrink-0 font-bold">{money(t.amount_cents - t.fee_cents)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
