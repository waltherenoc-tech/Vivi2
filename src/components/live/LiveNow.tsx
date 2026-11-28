"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { tr } from "@/lib/i18n";
import { getSupabase } from "@/lib/supabase/client";

interface LiveRow { channel_id: string; title: string; playback_id: string | null; started_at: string | null; channel: { handle: string; name: string; avatar_url: string | null } | null }

/** Channels broadcasting right now (refreshes every 30 s). */
function useLiveNow(channelId?: string) {
  const [rows, setRows] = useState<LiveRow[]>([]);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    let off = false;
    const load = async () => {
      let q = sb.from("live_streams").select("channel_id, title, playback_id, started_at, channel:channels(handle, name, avatar_url)").eq("status", "active").order("started_at", { ascending: false }).limit(12);
      if (channelId) q = q.eq("channel_id", channelId);
      const { data } = await q;
      if (!off) setRows(((data ?? []) as unknown as LiveRow[]).filter((r) => r.channel && r.playback_id));
    };
    load();
    const t = setInterval(load, 30_000);
    return () => { off = true; clearInterval(t); };
  }, [channelId]);
  return rows;
}

function LivePill() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-lens px-1.5 py-0.5 text-[11px] font-bold uppercase text-white">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />{tr("Live")}
    </span>
  );
}

/** "Live now" rail for the home page. Renders nothing when nobody is live. */
export function LiveNowRail() {
  const rows = useLiveNow();
  if (!rows.length) return null;
  return (
    <section className="mb-8" aria-label={tr("Live now")}>
      <h2 className="mb-3 flex items-center gap-2 text-xl font-bold"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-lens" />{tr("Live now")}</h2>
      <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
        {rows.map((r) => (
          <Link key={r.channel_id} href={`/live/${r.channel!.handle}`} className="group w-[280px] shrink-0 snap-start sm:w-[320px]">
            <div className="relative aspect-video overflow-hidden rounded-[var(--radius-card)] bg-black ring-2 ring-transparent transition group-hover:ring-[#ff1f8f]">
              <Image src={`https://image.mux.com/${r.playback_id}/thumbnail.webp?width=640`} alt="" fill sizes="320px" className="object-cover" unoptimized />
              <span className="absolute left-2 top-2"><LivePill /></span>
            </div>
            <div className="mt-2 flex gap-2.5">
              {r.channel!.avatar_url ? <Image src={r.channel!.avatar_url} alt="" width={32} height={32} className="h-8 w-8 rounded-full object-cover" unoptimized /> : <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-lens text-sm font-bold text-white">{r.channel!.name[0]?.toUpperCase()}</span>}
              <div className="min-w-0">
                <p className="line-clamp-2 text-sm font-semibold">{r.title || r.channel!.name}</p>
                <p className="truncate text-xs text-fog">{r.channel!.name}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Button shown on a channel page while that channel is live. */
export function LiveNowButton({ channelId, handle }: { channelId: string; handle: string }) {
  const rows = useLiveNow(channelId);
  if (!rows.length) return null;
  return (
    <Link href={`/live/${handle}`} className="inline-flex h-10 items-center gap-2 rounded-full bg-lens px-4 text-sm font-semibold text-white">
      <span className="h-2 w-2 animate-pulse rounded-full bg-white" />{tr("Live now · Watch")}
    </Link>
  );
}
