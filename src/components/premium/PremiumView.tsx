"use client";


import { isNativeApp } from "@/lib/native";
import { currentLang, tr } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowDownToLine, BadgeCheck, CheckCircle2, Infinity as InfinityIcon, Loader2 } from "lucide-react";
import { authedFetch } from "@/lib/services/remote";
import { refreshPremium, usePremium } from "@/lib/billing/usePremium";
import { useSession } from "@/lib/store/session";
import { cn } from "@/lib/format";
import { useToast } from "../ui/Toast";

const PERKS = [
  { icon: ArrowDownToLine, title: "Watch offline", body: "Download videos inside the app and play them with no internet: on the plane, on the road, anywhere." },
  { icon: InfinityIcon, title: "Upload without limits", body: "Free accounts publish 5 videos every 30 days. Premium uploads as much as you want." },
  { icon: BadgeCheck, title: "Premium badge", body: "A Premium badge on your account, and you help keep Vivi2 independent." },
];

const PLANS = {
  monthly: { price: "$5.99", per: "month", note: "Billed every month." },
  yearly: { price: "$59.99", per: "year", note: "Billed once a year. That's $5.00 a month." },
} as const;
type Plan = keyof typeof PLANS;

const dateFmt = (iso: string) => new Date(iso).toLocaleDateString(currentLang() === "es" ? "es-US" : "en-US", { month: "long", day: "numeric", year: "numeric" });

export function PremiumView() {
  const { user, ready, mode } = useSession();
  const p = usePremium();
  const toast = useToast();
  const params = useSearchParams();
  const result = params.get("status");
  const [busy, setBusy] = useState<"checkout" | "portal" | null>(null);
  const [plan, setPlan] = useState<Plan>(params.get("plan") === "monthly" ? "monthly" : "yearly");
  const [waiting, setWaiting] = useState(result === "success");

  // After paying, Stripe tells our server through a webhook; give it a few seconds.
  useEffect(() => {
    if (result !== "success") return;
    let tries = 0;
    const id = setInterval(async () => {
      tries++;
      await refreshPremium();
      if (tries >= 10) { clearInterval(id); setWaiting(false); }
    }, 2000);
    return () => clearInterval(id);
  }, [result]);
  useEffect(() => {
    if (p.premium && waiting) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- stop the "activating" state once the webhook lands
      setWaiting(false);
      toast(tr("Welcome to Vivi2 Premium"));
    }
  }, [p.premium, waiting, toast]);

  async function go(kind: "checkout" | "portal") {
    setBusy(kind);
    try {
      const r = await authedFetch(`/api/billing/${kind}`, { method: "POST", body: kind === "checkout" ? JSON.stringify({ plan }) : undefined });
      const j = (await r.json()) as { url?: string; error?: string };
      if (j.url) return void (window.location.href = j.url);
      toast(
        j.error === "already_premium" ? tr("You already have Premium.") :
        j.error === "unauthorized" ? tr("Sign in again, then retry.") :
        j.error === "not_configured" ? tr("Payments aren't set up on the server yet.") :
        tr("Couldn't reach the payment page. Try again in a moment."),
        { tone: "error" },
      );
    } catch {
      toast(tr("Couldn't reach the payment page. Check your connection."), { tone: "error" });
    }
    setBusy(null);
  }

  const signedIn = ready && user && mode === "supabase";
  const btn = "inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold disabled:opacity-60";

  const [native] = useState(isNativeApp);
  let action: React.ReactNode;
  if (!ready || (signedIn && !p.loaded)) action = <div className={cn(btn, "bg-graphite")}><Loader2 className="h-5 w-5 animate-spin" /></div>;
  else if (!signedIn) action = <Link href="/sign-in?next=/premium" className={cn(btn, "bg-lens-soft text-white")}>{tr("Sign in to subscribe")}</Link>;
  else if (p.premium)
    action = (
      <button onClick={() => go("portal")} disabled={busy !== null} className={cn(btn, "border border-steel hover:bg-graphite")}>
        {busy === "portal" && <Loader2 className="h-4 w-4 animate-spin" />}{tr("Manage subscription")}
      </button>
    );
  else if (waiting) action = <div className={cn(btn, "bg-graphite")}><Loader2 className="h-5 w-5 animate-spin text-volt" />{tr("Activating Premium…")}</div>;
  else if (!p.enabled) action = <div className={cn(btn, "bg-graphite text-fog")}>{tr("Payments coming soon")}</div>;
  else if (native) action = <div className={cn(btn, "h-auto bg-graphite py-3 text-center text-sm text-fog")}>{tr("Premium isn't available to buy in the app.")}</div>;
  else
    action = (
      <button onClick={() => go("checkout")} disabled={busy !== null} className={cn(btn, "bg-lens-soft text-white hover:brightness-105")}>
        {busy === "checkout" && <Loader2 className="h-4 w-4 animate-spin" />}{plan === "yearly" ? tr("Get Premium yearly") : tr("Get Premium monthly")}
      </button>
    );

  return (
    <div className="mx-auto grid max-w-[1080px] gap-x-10 gap-y-8 px-4 pb-14 pt-8 sm:px-6 md:grid-cols-[1fr_380px] md:items-start md:pt-14">
      <section className="order-1 md:order-none md:col-start-1 md:row-start-1">
        <p className="font-display text-[15px] font-bold"><span className="text-lens">{tr("Vivi2 Premium")}</span></p>
        <h1 className="mt-2 font-display text-[clamp(38px,7vw,64px)] font-extrabold leading-[0.95] tracking-[-0.045em]">
          {tr("Keep watching when the signal drops.")}
        </h1>
        <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed text-fog">
          {tr("Save videos inside Vivi2, publish as much as you create, and help keep the platform independent.")}
        </p>
      </section>
      <ul className="order-3 space-y-6 md:order-none md:col-start-1 md:row-start-2">
          {PERKS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-graphite"><Icon className="h-5 w-5 text-volt" /></span>
              <span>
                <span className="block font-semibold">{tr(title)}</span>
                <span className="mt-0.5 block max-w-[48ch] text-[15px] leading-relaxed text-fog">{tr(body)}</span>
              </span>
            </li>
          ))}
      </ul>

      <aside className="order-2 rounded-[28px] bg-charcoal p-6 md:order-none md:sticky md:top-[calc(var(--header-h)+24px)] md:col-start-2 md:row-span-2 md:row-start-1">
        {p.premium ? (
          <>
            <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5 text-volt" />{tr("You're Premium")}</p>
            <p className="mt-2 text-sm text-fog">
              {p.renewsAt
                ? p.cancelAtPeriodEnd
                  ? tr("Cancelled. Premium stays on until {date}.", { date: dateFmt(p.renewsAt) })
                  : tr("Renews on {date} for {price}.", { date: dateFmt(p.renewsAt), price: p.plan === "year" ? "$59.99" : "$5.99" })
                : tr("Thanks for backing Vivi2.")}
            </p>
            {p.status === "past_due" && <p className="mt-3 rounded-xl bg-danger/10 px-3 py-2 text-sm">{tr("Your last payment didn't go through. Update your card in Manage subscription.")}</p>}
            <div className="mt-6">{action}</div>
            <Link href="/downloads" className="mt-3 block text-center text-sm font-semibold text-fog hover:text-paper">{tr("Go to Downloads")}</Link>
          </>
        ) : (
          <>
            <div role="radiogroup" aria-label={tr("Billing")} className="grid grid-cols-2 gap-1 rounded-full bg-ink p-1">
              {(["monthly", "yearly"] as const).map((k) => (
                <button
                  key={k}
                  role="radio"
                  aria-checked={plan === k}
                  onClick={() => setPlan(k)}
                  className={cn("h-10 rounded-full text-sm font-semibold transition-colors", plan === k ? "bg-paper text-ink" : "text-fog hover:text-paper")}
                >
                  {k === "monthly" ? tr("Monthly") : tr("Yearly")}
                  {k === "yearly" && <span className={cn("ml-1.5 rounded-full px-1.5 py-px text-[11px] font-bold", "bg-lens text-white")}>{tr("Save $11.89")}</span>}
                </button>
              ))}
            </div>
            <p className="mt-6 flex items-baseline gap-1.5">
              <span className="font-display text-[56px] font-extrabold leading-none tracking-[-0.04em]">{PLANS[plan].price}</span>
              <span className="text-fog">/ {tr(PLANS[plan].per)}</span>
            </p>
            <p className="mt-2 text-sm text-fog">{tr(PLANS[plan].note)} {tr("Cancel anytime and keep Premium until the end of the period you paid for.")}</p>
            {result === "cancelled" && <p className="mt-4 rounded-xl bg-graphite px-3 py-2 text-sm">{tr("Checkout was cancelled. You weren't charged.")}</p>}
            <div className="mt-6">{action}</div>
            <p className="mt-4 text-center text-xs leading-relaxed text-mist">{tr("Secure payment by Stripe. Card, Apple Pay and Google Pay.")} <Link href="/terms" className="underline">{tr("Terms")}</Link></p>
          </>
        )}
      </aside>
    </div>
  );
}
