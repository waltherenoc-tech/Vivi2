"use client";

import { useEffect, useState } from "react";
import { Crown, Lock } from "lucide-react";
import { tr } from "@/lib/i18n";
import { getSupabase } from "@/lib/supabase/client";
import { isReal } from "@/lib/data/registry";
import { formatDuration } from "@/lib/format";
import { money, useCreatorOffer } from "@/lib/useCreatorOffer";
import { SupportButtons } from "./SupportButtons";

type Preview = { id: string; title: string; thumbnail_url: string | null; duration_sec: number | null };

/** Locked members-only videos on a channel page, with a Join button. */
export function MembersShelf({ channelId, channelName }: { channelId: string; channelName: string }) {
  const offer = useCreatorOffer(channelId);
  const [items, setItems] = useState<Preview[]>([]);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !isReal(channelId)) return;
    sb.rpc("members_only_previews", { p_channel: channelId }).then(({ data }) => setItems((data as Preview[]) ?? []));
  }, [channelId]);
  if (!offer.membershipEnabled || offer.isMember || !items.length) return null;
  return (
    <section className="mb-8 rounded-[var(--radius-card)] bg-charcoal p-4 ring-1 ring-steel sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Crown className="h-5 w-5" />{tr("Members only")}</h2>
          <p className="text-sm text-fog">{offer.perks || tr("{n} exclusive videos for members · {price}/month", { n: items.length, price: money(offer.priceCents) })}</p>
        </div>
        <div className="flex gap-2"><SupportButtons channelId={channelId} channelName={channelName} size="sm" /></div>
      </div>
      <div className="no-scrollbar -mx-1 mt-4 flex gap-3 overflow-x-auto px-1">
        {items.map((v) => (
          <div key={v.id} className="w-56 shrink-0">
            <div className="relative aspect-video overflow-hidden rounded-[var(--radius-thumb)] bg-graphite">
              {v.thumbnail_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={v.thumbnail_url} alt="" className="h-full w-full object-cover blur-[2px] brightness-75" />
              )}
              <span className="absolute inset-0 grid place-items-center"><span className="grid h-10 w-10 place-items-center rounded-full bg-black/60 text-white"><Lock className="h-5 w-5" /></span></span>
              {v.duration_sec ? <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/80 px-1.5 py-0.5 text-[12px] font-semibold text-white">{formatDuration(v.duration_sec)}</span> : null}
            </div>
            <p className="mt-2 line-clamp-2 text-sm font-semibold">{v.title}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
