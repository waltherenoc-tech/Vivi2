"use client";


import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2, SearchX } from "lucide-react";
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
  if (state === "missing")
    return <EmptyState icon={SearchX} title={tr("This video isn't available")} body={tr("It may be private, still processing, or removed.")} action={<Link href="/" className="inline-flex h-10 items-center rounded-full bg-volt px-5 text-sm font-semibold text-volt-ink">{tr("Back to Home")}</Link>} />;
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
