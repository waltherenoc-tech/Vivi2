import Image from "next/image";
import Link from "next/link";
import type { Short } from "@/lib/types";
import { catalog } from "@/lib/services/catalog";
import { formatViews } from "@/lib/format";

export function ShortCard({ short }: { short: Short }) {
  const creator = catalog.getCreator(short.creatorId)!;
  return (
    <Link href={`/shorts?id=${short.id}`} className="group relative block aspect-[9/16] w-[168px] shrink-0 snap-start overflow-hidden rounded-[var(--radius-card)] bg-charcoal sm:w-[188px]">
      {short.posterUrl && <Image src={short.posterUrl} alt="" fill sizes="190px" className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-3">
        <p className="line-clamp-2 text-[14px] font-semibold leading-snug">{short.caption}</p>
        <p className="mt-1 text-xs text-fog">{formatViews(short.views)}</p>
        <p className="mt-0.5 truncate text-xs text-mist">@{creator.handle}</p>
      </div>
    </Link>
  );
}
