import Image from "next/image";
import Link from "next/link";
import type { Video } from "@/lib/types";
import { catalog } from "@/lib/services/catalog";
import { formatDuration, formatViews } from "@/lib/format";
import { VerifiedBadge } from "../ui/VerifiedBadge";

/** Ranked list: the rank is real information here, so it gets the big type. */
export function TrendingList({ videos }: { videos: Video[] }) {
  return (
    <ol className="grid gap-x-8 gap-y-2 md:grid-cols-2">
      {videos.map((v, i) => {
        const c = catalog.getCreator(v.creatorId)!;
        return (
          <li key={v.id}>
            <Link href={`/watch/${v.id}`} className="group flex items-center gap-4 rounded-xl p-2 hover:bg-charcoal">
              <span className={`w-11 shrink-0 text-right font-display text-[44px] font-extrabold leading-none tracking-[-0.06em] tabular-nums ${i < 3 ? "text-volt" : "text-steel group-hover:text-mist"}`}>
                {i + 1}
              </span>
              <span className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-charcoal sm:w-40">
                <Image src={v.thumbnailUrl} alt="" fill sizes="160px" className="object-cover" />
                {v.durationSec > 0 && <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-[11px] font-semibold tabular-nums text-white">{formatDuration(v.durationSec)}</span>}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[14px] font-semibold leading-snug">{v.title}</span>
                <span className="mt-1 flex items-center gap-1 text-[12px] text-fog">
                  {c.name}
                  {c.verified && <VerifiedBadge className="h-3 w-3" />}
                </span>
                <span className="text-[12px] text-mist">{formatViews(v.views)}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
