"use client";


import { tr } from "@/lib/i18n";
import Image from "next/image";
import Link from "next/link";
import { SectionHeader, Rail } from "@/components/home/Rail";
import { CreatorCard } from "@/components/channel/CreatorCard";
import { VideoCard, VideoGrid } from "@/components/video/VideoCard";
import { catalog } from "@/lib/services/catalog";
import { useCatalogVersion } from "@/lib/data/useCatalogVersion";
import { CATEGORIES } from "@/lib/types";
import { formatCount } from "@/lib/format";

export default function ExplorePage() {
  useCatalogVersion();
  const videos = catalog.allVideos();
  const rising = catalog.listCreators().filter((c) => c.subscribers < 1_000_000).sort((a, b) => a.subscribers - b.subscribers);
  const deep = [...videos].filter((v) => v.durationSec > 20 * 60).sort((a, b) => b.views - a.views).slice(0, 4);
  return (
    <div className="mx-auto max-w-[1800px] space-y-12 px-4 pb-10 pt-6 sm:px-6">
      <header>
        <h1 className="font-display text-[34px] font-extrabold leading-none tracking-[-0.04em] sm:text-5xl">{tr("Explore")}</h1>
        <p className="mt-2 max-w-prose text-fog">{tr("Browse by topic, find creators before everyone else does, or settle in with something long.")}</p>
      </header>

      <section>
        <SectionHeader title={tr("Browse by category")} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
          {CATEGORIES.map((c) => {
            const list = videos.filter((v) => v.category === c);
            const top = [...list].sort((a, b) => b.views - a.views)[0];
            return (
              <Link key={c} href={list.length ? `/?c=${c}` : `/search?q=${encodeURIComponent(c)}`} className="group relative block aspect-[16/10] overflow-hidden rounded-[var(--radius-card)] bg-charcoal">
                {top?.thumbnailUrl && <Image src={top.thumbnailUrl} alt="" fill sizes="(min-width:1024px) 25vw, 50vw" className="object-cover opacity-60 transition-[opacity,transform] duration-300 group-hover:scale-[1.03] group-hover:opacity-80" />}
                <span className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
                <span className="absolute bottom-3 left-4">
                  <span className="block font-display text-xl font-bold tracking-tight">{tr(c)}</span>
                  <span className="text-xs text-fog">{list.length ? `${list.length} videos, ${formatCount(list.reduce((n, v) => n + v.views, 0))} views` : tr("Nothing here yet")}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {rising.length > 0 && <section>
        <SectionHeader title={tr("Rising creators")} note={tr("Smaller channels growing fast. Subscribe early.")} />
        <Rail label={tr("Rising creators")}>{rising.map((c) => <CreatorCard key={c.id} creator={c} />)}</Rail>
      </section>}

      {deep.length > 0 && <section>
        <SectionHeader title={tr("Worth the long watch")} note={tr("Twenty minutes or more")} />
        <VideoGrid>{deep.map((v) => <VideoCard key={v.id} video={v} />)}</VideoGrid>
      </section>}
    </div>
  );
}
