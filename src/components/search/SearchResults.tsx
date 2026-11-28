"use client";


import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SearchX, SlidersHorizontal } from "lucide-react";
import { CATEGORIES, type Category } from "@/lib/types";
import { useCatalogVersion } from "@/lib/data/useCatalogVersion";
import { catalog, type DurationFilter, type SortOrder, type UploadWindow } from "@/lib/services/catalog";
import { cn, formatCount } from "@/lib/format";
import { SubscribeButton } from "../channel/SubscribeButton";
import { Avatar } from "../ui/Avatar";
import { EmptyState } from "../ui/EmptyState";
import { VerifiedBadge } from "../ui/VerifiedBadge";
import { VideoRow } from "../video/VideoCard";

type Kind = "all" | "videos" | "channels" | "playlists";

function Select<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-fog">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className="h-9 rounded-lg border border-steel bg-charcoal px-2.5 text-sm text-paper focus:border-volt/70 focus:outline-none">
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

export function SearchResults() {
  const cv = useCatalogVersion();
  const params = useSearchParams();
  const router = useRouter();
  const q = params.get("q") ?? "";
  const get = <T extends string>(k: string, d: T) => (params.get(k) as T) || d;
  const kind = get<Kind>("type", "all");
  const sort = get<SortOrder>("sort", "relevance");
  const uploaded = get<UploadWindow>("uploaded", "any");
  const duration = get<DurationFilter>("duration", "any");
  const catParam = params.get("category");
  const category: Category | "All" = catParam && (CATEGORIES as readonly string[]).includes(catParam) ? (catParam as Category) : "All";
  const [filtersOpen, setFiltersOpen] = useState(false);

  const update = (k: string, v: string, def: string) => {
    const next = new URLSearchParams(params.toString());
    if (v === def) next.delete(k);
    else next.set(k, v);
    router.replace(`/search?${next.toString()}`, { scroll: false });
  };

  // cv re-runs the search when real content finishes loading.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const results = useMemo(() => catalog.search({ query: q, category, sort, uploaded, duration }), [q, category, sort, uploaded, duration, cv]);
  const activeFilters = [sort !== "relevance", uploaded !== "any", duration !== "any", category !== "All"].filter(Boolean).length;
  const total = results.videos.length + results.creators.length + results.playlists.length;

  if (!q.trim())
    return <EmptyState icon={SearchX} title={tr("Search Vivi2")} body={tr("Find videos, creators and playlists. Try a topic like 'speedrun', 'recipe' or 'physics'.")} />;

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-10 pt-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "videos", "channels", "playlists"] as Kind[]).map((k) => (
          <button key={k} onClick={() => update("type", k, "all")} aria-pressed={kind === k} className={cn("h-8 rounded-lg px-3 text-sm font-medium capitalize", kind === k ? "bg-paper text-ink" : "bg-graphite hover:bg-steel")}>{k}</button>
        ))}
        <button onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen} className="ml-auto flex h-8 items-center gap-2 rounded-full px-3 text-sm font-semibold hover:bg-graphite">
          <SlidersHorizontal className="h-4 w-4" /> {tr("Filters")}{activeFilters ? ` (${activeFilters})` : ""}
        </button>
      </div>

      {filtersOpen && (
        <div className="mt-3 grid animate-pop grid-cols-2 gap-3 rounded-2xl border border-steel bg-charcoal p-4 sm:grid-cols-4">
          <Select label={tr("Sort by")} value={sort} onChange={(v) => update("sort", v, "relevance")} options={[["relevance", tr("Relevance")], ["newest", tr("Newest")], ["views", tr("Most viewed")]]} />
          <Select label={tr("Upload date")} value={uploaded} onChange={(v) => update("uploaded", v, "any")} options={[["any", tr("Any time")], ["today", tr("Today")], ["week", tr("This week")], ["month", tr("This month")], ["year", tr("This year")]]} />
          <Select label={tr("Duration")} value={duration} onChange={(v) => update("duration", v, "any")} options={[["any", tr("Any length")], ["short", tr("Under 4 minutes")], ["medium", tr("4 to 20 minutes")], ["long", tr("Over 20 minutes")]]} />
          <Select label={tr("Category")} value={category} onChange={(v) => update("category", v, "All")} options={[["All", tr("All categories")], ...CATEGORIES.map((c) => [c, c] as [Category, string])]} />
        </div>
      )}

      <p className="mt-5 text-sm text-fog">{total} {tr("results for")}{" "}<span className="text-paper">&ldquo;{q}&rdquo;</span></p>

      {total === 0 && (
        <p className="mt-4 text-sm text-fog">{tr("Nothing matches yet. Try another word, or check back as more creators upload.")}</p>
      )}

      {(kind === "all" || kind === "channels") && results.creators.length > 0 && (
        <ul className="mt-6 space-y-4 border-b border-steel pb-6">
          {results.creators.map((c) => (
            <li key={c.id} className="flex items-center gap-4 sm:gap-6">
              <Link href={`/channel/${c.handle}`} className="flex flex-1 items-center gap-4 rounded-xl sm:gap-6">
                <span className="flex w-[44%] max-w-[360px] justify-center sm:w-[40%]"><Avatar name={c.name} src={c.avatarUrl || undefined} size={96} /></span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-lg font-semibold">{c.name}{c.verified && <VerifiedBadge />}</span>
                  <span className="block text-[13px] text-fog">@{c.handle} / {formatCount(c.subscribers)} {tr("subscribers")}</span>
                  <span className="mt-1 hidden line-clamp-2 text-[13px] text-mist sm:block">{c.description}</span>
                </span>
              </Link>
              <div className="hidden sm:block"><SubscribeButton creatorId={c.id} creatorName={c.name} /></div>
            </li>
          ))}
        </ul>
      )}

      {(kind === "all" || kind === "playlists") && results.playlists.length > 0 && (
        <ul className="mt-6 space-y-3">
          {results.playlists.map((p) => {
            const c = catalog.getCreator(p.ownerId)!;
            return (
              <li key={p.id}>
                <Link href={`/watch/${p.videoIds[0]}`} className="flex items-center justify-between rounded-xl border border-steel bg-charcoal p-4 hover:bg-graphite">
                  <span><span className="font-semibold">{p.name}</span><span className="block text-[13px] text-fog">{c.name}, {p.videoIds.length} {tr("videos")}</span></span>
                  <span className="text-sm font-semibold text-volt">{tr("Play all")}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {(kind === "all" || kind === "videos") && (
        <div className="mt-6 space-y-5">
          {results.videos.map((v) => <VideoRow key={v.id} video={v} showDescription />)}
        </div>
      )}

    </div>
  );
}
