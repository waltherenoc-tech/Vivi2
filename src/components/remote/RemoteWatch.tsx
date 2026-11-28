"use client";


import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Crown, Loader2, SearchX } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { SupportButtons } from "../money/SupportButtons";
import { catalog } from "@/lib/services/catalog";
import { loadVideo, type VideoRow } from "@/lib/services/remote";
import { WatchView } from "../watch/WatchView";
import { EmptyState } from "../ui/EmptyState";
import { Skeleton } from "../ui/Skeleton";

/** Watch page for videos stored in Supabase (ids not in the demo catalog). */
/** Shorts can also be opened on the regular watch page (e.g. from Studio). */
function shortAsVideo(id: string) {
  const s = catalog.listShorts().find((x) => x.id === id);
  if (!s) return undefined;
  return { id: s.id, title: s.caption, description: "", creatorId: s.creatorId, category: "Entertainment" as const, tags: [], durationSec: 0, views: s.views, likes: s.likes, commentCount: s.commentCount, publishedAt: s.publishedAt, thumbnailUrl: s.posterUrl, playback: s.playback, visibility: "public" as const };
}

export function RemoteWatch({ id }: { id: string }) {
  const [state, setState] = useState<"loading" | "missing" | VideoRow>("loading");
  useEffect(() => {
    let alive = true;
    loadVideo(id).then((row) => alive && setState(row ?? "missing")).catch(() => alive && setState("missing"));
    return () => { alive = false; };
  }, [id]);

  if (state === "loading")
    return (
      <div className="mx-auto max-w-[1760px] sm:px-6 sm:pt-4">
        <Skeleton className="aspect-video w-full sm:rounded-2xl xl:w-[calc(100%-426px)]" />
        <Skeleton className="mx-4 mt-4 h-6 w-2/3 sm:mx-0" />
      </div>
    );
  if (state === "missing") return <MissingOrMembers id={id} />;
  if (state.status !== "ready")
    return (
      <EmptyState
        icon={Loader2}
        title={state.status === "errored" ? tr("Processing failed") : tr("Still processing")}
        body={state.status === "errored" ? tr("The video host couldn't process this file. Delete it in Vivi2 Studio and upload it again.") : tr("This video is being encoded for every screen size. Refresh in a minute or two.")}
        action={<Link href="/studio" className="inline-flex h-10 items-center rounded-full border border-steel px-5 text-sm font-semibold hover:bg-graphite">{tr("Open Vivi2 Studio")}</Link>}
      />
    );
  const video = catalog.getVideo(id) ?? shortAsVideo(id);
  if (!video) return <EmptyState icon={SearchX} title={tr("This video isn't available")} body={tr("It may be private or removed.")} />;
  return <WatchView key={id} video={video} />;
}

/** A members-only video shows who to join; anything else is simply unavailable. */
function MissingOrMembers({ id }: { id: string }) {
  const [gate, setGate] = useState<{ title: string; channel_id: string; channel_handle: string; channel_name: string } | null | undefined>(undefined);
  useEffect(() => {
    const sb = getSupabase();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- no database: nothing to gate
    if (!sb) return setGate(null);
    sb.rpc("members_only_gate", { p_video: id }).then(({ data }) => setGate(((data as typeof gate[]) ?? [])[0] ?? null));
  }, [id]);
  if (gate === undefined) return <Skeleton className="mx-auto mt-10 h-40 w-full max-w-md" />;
  if (!gate)
    return <EmptyState icon={SearchX} title={tr("This video isn't available")} body={tr("It may be private, still processing, or removed.")} action={<Link href="/" className="inline-flex h-10 items-center rounded-full bg-volt px-5 text-sm font-semibold text-volt-ink">{tr("Back to Home")}</Link>} />;
  return (
    <EmptyState
      icon={Crown}
      title={tr("Members only")}
      body={tr("\u201c{title}\u201d is for members of {name}. Join to watch it and everything else they make for members.", { title: gate.title, name: gate.channel_name })}
      action={<div className="flex flex-wrap justify-center gap-2"><SupportButtons channelId={gate.channel_id} channelName={gate.channel_name} /><Link href={`/channel/${gate.channel_handle}`} className="inline-flex h-10 items-center rounded-full border border-steel px-4 text-sm font-semibold">{tr("Go to channel")}</Link></div>}
    />
  );
}
