"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Copy, Crown, Gift, Share2, UserPlus } from "lucide-react";
import { tr } from "@/lib/i18n";
import { getSupabase } from "@/lib/supabase/client";
import { useSession } from "@/lib/store/session";
import { shareLink } from "@/lib/share";
import { useToast } from "../ui/Toast";

interface Stats { joined: number; premium: number; bonusUntil: string | null }

/** Invite & earn: a personal link; every friend who goes Premium gives you a free month. */
export function InviteView() {
  const { user, mode } = useSession();
  const toast = useToast();
  const [stats, setStats] = useState<Stats | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the site's origin on the client
    setOrigin(window.location.origin);
    const sb = getSupabase();
    if (!sb || !user) return;
    (async () => {
      const [{ data: refs }, { data: bonus }] = await Promise.all([
        sb.from("referrals").select("rewarded_at").eq("referrer_id", user.id),
        sb.from("premium_bonus").select("until").eq("user_id", user.id).maybeSingle(),
      ]);
      const list = (refs ?? []) as { rewarded_at: string | null }[];
      setStats({ joined: list.length, premium: list.filter((r) => r.rewarded_at).length, bonusUntil: bonus && new Date(bonus.until) > new Date() ? bonus.until : null });
    })();
  }, [user]);

  const link = user ? `${origin}/?ref=${user.handle}` : "";

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
      <div className="overflow-hidden rounded-[28px] bg-lens p-[1.5px]">
        <div className="rounded-[27px] bg-black p-6 text-white sm:p-8">
          <Gift className="h-9 w-9" />
          <h1 className="mt-4 font-brand text-2xl font-bold sm:text-3xl">{tr("Invite friends, get Premium free")}</h1>
          <p className="mt-2 max-w-prose text-white/75">{tr("Share your link. When a friend joins Vivi2 with it and goes Premium, you get a month of Premium on us. No limit.")}</p>

          {mode !== "supabase" || !user ? (
            <Link href="/sign-in" className="mt-6 inline-flex h-11 items-center rounded-full bg-white px-6 text-sm font-semibold text-black">{tr("Sign in to get your link")}</Link>
          ) : (
            <>
              <div className="mt-6 flex items-center gap-2 rounded-2xl bg-white/10 p-1.5 pl-4">
                <code className="min-w-0 flex-1 truncate text-sm">{link}</code>
                <button onClick={() => navigator.clipboard?.writeText(link).then(() => toast(tr("Link copied")))} className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-black"><Copy className="h-4 w-4" />{tr("Copy")}</button>
              </div>
              <button onClick={async () => { if ((await shareLink(`/?ref=${user.handle}`, tr("Join me on Vivi2"))) === "copied") toast(tr("Link copied")); }} className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-white/10 px-4 text-sm font-semibold hover:bg-white/20">
                <Share2 className="h-4 w-4" />{tr("Share")}
              </button>
            </>
          )}
        </div>
      </div>

      {stats && (
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <Stat icon={UserPlus} label={tr("Friends who joined")} value={String(stats.joined)} />
          <Stat icon={Crown} label={tr("Went Premium")} value={String(stats.premium)} />
          <Stat icon={Gift} label={tr("Free Premium until")} value={stats.bonusUntil ? new Date(stats.bonusUntil).toLocaleDateString() : "—"} />
        </div>
      )}

      <h2 className="mt-10 text-lg font-bold">{tr("How it works")}</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-fog">
        <li>{tr("Send your link to friends by text, WhatsApp or social media.")}</li>
        <li>{tr("They create their Vivi2 account from your link.")}</li>
        <li>{tr("When they start Premium, 30 days of Premium are added to your account automatically.")}</li>
      </ol>
    </div>
  );
}

function Stat({ icon: I, label, value }: { icon: typeof Gift; label: string; value: string }) {
  return (
    <div className="rounded-[var(--radius-card)] bg-charcoal p-4 ring-1 ring-steel">
      <I className="h-5 w-5 text-fog" />
      <p className="mt-2 text-2xl font-bold tabular-nums">{value}</p>
      <p className="text-sm text-fog">{label}</p>
    </div>
  );
}
