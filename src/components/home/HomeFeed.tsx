"use client";


import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Flame } from "lucide-react";
import { CATEGORIES, type Category, type Video } from "@/lib/types";
import { catalog } from "@/lib/services/catalog";
import { hasSignals, recommend } from "@/lib/services/recommend";
import { useLibrary } from "@/lib/store/library";
import { useCatalogVersion } from "@/lib/data/useCatalogVersion";
import { Upload } from "lucide-react";
import { CreatorCard } from "../channel/CreatorCard";
import { ShortCard } from "../shorts/ShortCard";
import { EmptyState } from "../ui/EmptyState";
import { VideoCardSkeleton } from "../ui/Skeleton";
import { VideoCard, VideoGrid } from "../video/VideoCard";
import { CategoryChips } from "./CategoryChips";
import { Rail, SectionHeader } from "./Rail";
import { Spotlight } from "./Spotlight";
import { TrendingList } from "./TrendingList";
import { LiveNowRail } from "../live/LiveNow";

function parseCategory(v: string | null): Category | "All" {
  return v && (CATEGORIES as readonly string[]).includes(v) ? (v as Category) : "All";
}

export function HomeFeed() {
  const router = useRouter();
  const params = useSearchParams();
  const category = parseCategory(params.get("c"));
  const { signals, hidden, hydrated } = useLibrary();
  const cv = useCatalogVersion();

  const setCategory = (c: Category | "All") => {
    router.replace(c === "All" ? "/" : `/?c=${encodeURIComponent(c)}`, { scroll: false });
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="mx-auto max-w-[1800px] px-4 sm:px-6">
      <CategoryChips value={category} onChange={setCategory} />
      {category === "All" && <LiveNowRail />}
      {catalog.allVideos().length === 0 ? (
        <div className="pb-8 pt-2">
          <EmptyState icon={Upload} title={tr("Be the first to upload")} body={tr("Nothing has been posted yet. Upload a video or a Short and it shows up here for everyone.")} action={<Link href="/upload" className="inline-flex h-10 items-center rounded-full bg-volt px-5 text-sm font-semibold text-volt-ink">{tr("Upload a video")}</Link>} />
        </div>
      ) : category === "All" ? <AllFeed key={cv} signals={signals} hidden={hidden} hydrated={hydrated} /> : <CategoryFeed key={`${category}-${cv}`} category={category} hidden={hidden} />}
    </div>
  );
}

function AllFeed({ signals, hidden, hydrated }: { signals: ReturnType<typeof useLibrary>["signals"]; hidden: string[]; hydrated: boolean }) {
  const trending = useMemo(() => catalog.trending(10), []);
  const spotlight = useMemo(() => trending[0], [trending]);
  const personalized = hydrated && hasSignals(signals);
  const recommended = useMemo(
    () => recommend(catalog.allVideos(), signals, { limit: 13 }).filter((v) => v.id !== spotlight.id).slice(0, 12),
    [signals, spotlight.id],
  );
  const recent = useMemo(() => catalog.recent(16).filter((v) => !hidden.includes(v.id) && v.id !== spotlight.id).slice(0, 12), [hidden, spotlight.id]);
  const creators = useMemo(() => [...catalog.listCreators()].sort((a, b) => b.subscribers - a.subscribers), []);

  return (
    <div className="space-y-12 pb-8 pt-2">
      <Spotlight video={spotlight} />

      <section>
        <SectionHeader
          title={personalized ? tr("Recommended for you") : tr("Popular right now")}
          note={personalized ? tr("Picked from what you watch, like and subscribe to on this device") : tr("Watch a few videos and this turns into recommendations for you")}
        />
        <VideoGrid>
          {hydrated ? recommended.map((v, i) => <VideoCard key={v.id} video={v} priority={i < 4} />) : Array.from({ length: 8 }, (_, i) => <VideoCardSkeleton key={i} />)}
        </VideoGrid>
      </section>

      {catalog.listShorts().length > 0 && <section>
        <SectionHeader title={tr("Vivi2 Shorts")} note={tr("Quick hits, vertical and full screen")} action={<Link href="/shorts" className="rounded-full px-3 py-1.5 text-sm font-semibold text-volt hover:bg-graphite">{tr("Open Shorts")}</Link>} />
        <Rail label={tr("Shorts")}>{catalog.listShorts().map((s) => <ShortCard key={s.id} short={s} />)}</Rail>
      </section>}

      <section>
        <SectionHeader title={tr("Trending")} note={tr("Ranked by views per hour since upload")} />
        <TrendingList videos={trending} />
      </section>

      <section>
        <SectionHeader title={tr("Creators to know")} note={tr("Channels people are subscribing to this week")} />
        <Rail label={tr("Popular creators")}>{creators.map((c) => <CreatorCard key={c.id} creator={c} />)}</Rail>
      </section>

      <section>
        <SectionHeader title={tr("Recently uploaded")} />
        <VideoGrid>{recent.map((v) => <VideoCard key={v.id} video={v} />)}</VideoGrid>
      </section>
    </div>
  );
}

function CategoryFeed({ category, hidden }: { category: Category; hidden: string[] }) {
  const [items, setItems] = useState<Video[]>(() => catalog.listVideos({ category, limit: 12 }).items);
  const [cursor, setCursor] = useState<number | null>(() => catalog.listVideos({ category, limit: 12 }).nextCursor);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || cursor === null) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        const page = catalog.listVideos({ category, cursor, limit: 12 });
        setItems((xs) => [...xs, ...page.items]);
        setCursor(page.nextCursor);
      }
    }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [category, cursor]);

  const visible = items.filter((v) => !hidden.includes(v.id));
  const creators = catalog.listCreators().filter((c) => c.primaryCategory === category);

  if (!visible.length)
    return <EmptyState icon={Flame} title={tr("No {c} videos yet", { c: tr(category).toLowerCase() })} body={tr("Be the first creator to post in this category, or pick another one above.")} action={<Link href="/upload" className="inline-flex h-10 items-center rounded-full bg-volt px-5 text-sm font-semibold text-volt-ink">{tr("Upload a video")}</Link>} />;

  return (
    <div className="space-y-10 pb-8 pt-2">
      {creators.length > 0 && (
        <section>
          <SectionHeader title={`${category} creators`} />
          <Rail label={`${category} creators`}>{creators.map((c) => <CreatorCard key={c.id} creator={c} />)}</Rail>
        </section>
      )}
      <section>
        <SectionHeader title={tr("Latest in {c}", { c: tr(category) })} note={`${visible.length} videos`} />
        <VideoGrid>{visible.map((v, i) => <VideoCard key={v.id} video={v} priority={i < 4} />)}</VideoGrid>
        {cursor !== null && (
          <div ref={sentinel} className="mt-8"><VideoGrid>{Array.from({ length: 4 }, (_, i) => <VideoCardSkeleton key={i} />)}</VideoGrid></div>
        )}
      </section>
    </div>
  );
}
