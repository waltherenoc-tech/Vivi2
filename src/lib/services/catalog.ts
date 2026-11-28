/**
 * Catalog service: the single entry point the UI uses to read content.
 * Today it is backed by the in-memory demo catalog. In Phase 8 a Supabase
 * implementation of the same interface replaces it (see docs/ARCHITECTURE.md).
 */
import { registry } from "../data/registry";
import type { Category, Comment, Creator, Playlist, Short, Video } from "../types";

export type SortOrder = "relevance" | "newest" | "views";
export type UploadWindow = "any" | "today" | "week" | "month" | "year";
export type DurationFilter = "any" | "short" | "medium" | "long";

export interface SearchParams {
  query: string;
  category?: Category | "All";
  sort?: SortOrder;
  uploaded?: UploadWindow;
  duration?: DurationFilter;
}

export interface SearchResults {
  videos: Video[];
  creators: Creator[];
  playlists: Playlist[];
}

export interface Page<T> {
  items: T[];
  nextCursor: number | null;
}

export interface CatalogService {
  allVideos(): Video[];
  listVideos(opts?: { category?: Category | "All"; cursor?: number; limit?: number }): Page<Video>;
  getVideo(id: string): Video | undefined;
  getCreator(idOrHandle: string): Creator | undefined;
  listCreators(): Creator[];
  videosByCreator(creatorId: string): Video[];
  shortsByCreator(creatorId: string): Short[];
  listShorts(): Short[];
  trending(limit?: number): Video[];
  recent(limit?: number): Video[];
  comments(videoId: string): Comment[];
  shortComments(shortId: string): Comment[];
  creatorPlaylists(creatorId: string): Playlist[];
  search(params: SearchParams): SearchResults;
  suggest(query: string, limit?: number): string[];
}

const NOW = () => Date.now();
// Read through the registry each call so newly loaded real content is included.
const R = {
  get videos() { return registry.videos; },
  get shorts() { return registry.shorts; },
  get creators() { return registry.creators; },
};

const byNewest = (a: { publishedAt: string }, b: { publishedAt: string }) =>
  b.publishedAt.localeCompare(a.publishedAt);

function normalize(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Simple weighted text relevance. Swap for Postgres full-text search (tsvector) in Phase 13. */
function scoreVideo(v: Video, terms: string[], creator?: Creator): number {
  const title = normalize(v.title);
  const tags = v.tags.map(normalize).join(" ");
  const desc = normalize(v.description);
  const cname = creator ? normalize(creator.name) : "";
  let score = 0;
  for (const t of terms) {
    if (title.includes(t)) score += 6;
    if (tags.includes(t)) score += 4;
    if (cname.includes(t)) score += 3;
    if (normalize(v.category).includes(t)) score += 2;
    if (desc.includes(t)) score += 1;
  }
  return score;
}

const WINDOW_HOURS: Record<UploadWindow, number> = {
  any: Infinity,
  today: 24,
  week: 24 * 7,
  month: 24 * 30,
  year: 24 * 365,
};

function creatorPlaylistsFor(creatorId: string): Playlist[] {
  const list = R.videos.filter((v) => v.creatorId === creatorId);
  if (list.length < 2) return [];
  const sortedPopular = [...list].sort((a, b) => b.views - a.views);
  return [
    { id: `pl-${creatorId}-popular`, name: "Most popular", videoIds: sortedPopular.map((v) => v.id), createdAt: list[0].publishedAt, ownerId: creatorId },
    { id: `pl-${creatorId}-start`, name: "Start here", videoIds: [...list].sort(byNewest).reverse().map((v) => v.id), createdAt: list[0].publishedAt, ownerId: creatorId },
  ];
}

export const catalog: CatalogService = {
  allVideos: () => R.videos,
  listVideos({ category = "All", cursor = 0, limit = 12 } = {}) {
    const pool = category === "All" ? R.videos : R.videos.filter((v) => v.category === category);
    const items = pool.slice(cursor, cursor + limit);
    const next = cursor + limit;
    return { items, nextCursor: next < pool.length ? next : null };
  },
  getVideo: (id) => R.videos.find((v) => v.id === id),
  getCreator: (key) => R.creators.find((c) => c.id === key || c.handle === key.replace(/^@/, "")),
  listCreators: () => R.creators,
  videosByCreator: (creatorId) => R.videos.filter((v) => v.creatorId === creatorId).sort(byNewest),
  shortsByCreator: (creatorId) => R.shorts.filter((s) => s.creatorId === creatorId),
  listShorts: () => R.shorts,
  trending(limit = 10) {
    // Views per hour since publish, dampened so brand-new uploads don't dominate.
    const now = NOW();
    return [...R.videos]
      .map((v) => {
        const hours = Math.max(1, (now - new Date(v.publishedAt).getTime()) / 3_600_000);
        return { v, s: v.views / Math.pow(hours + 6, 0.8) };
      })
      .sort((a, b) => b.s - a.s)
      .slice(0, limit)
      .map((x) => x.v);
  },
  recent: (limit = 8) => [...R.videos].sort(byNewest).slice(0, limit),
  // Real comments live in Supabase and are loaded by the Comments component.
  comments: () => [],
  shortComments: () => [],
  creatorPlaylists: creatorPlaylistsFor,
  search({ query, category = "All", sort = "relevance", uploaded = "any", duration = "any" }) {
    const terms = normalize(query).split(/\s+/).filter(Boolean);
    const now = NOW();
    let found = R.videos
      .map((v) => ({ v, s: terms.length ? scoreVideo(v, terms, R.creators.find((c) => c.id === v.creatorId)) : 1 }))
      .filter((x) => x.s > 0)
      .filter((x) => category === "All" || x.v.category === category)
      .filter((x) => (now - new Date(x.v.publishedAt).getTime()) / 3_600_000 <= WINDOW_HOURS[uploaded])
      .filter((x) => {
        const m = x.v.durationSec / 60;
        if (duration === "short") return m < 4;
        if (duration === "medium") return m >= 4 && m <= 20;
        if (duration === "long") return m > 20;
        return true;
      });
    if (sort === "newest") found = found.sort((a, b) => byNewest(a.v, b.v));
    else if (sort === "views") found = found.sort((a, b) => b.v.views - a.v.views);
    else found = found.sort((a, b) => b.s - a.s || b.v.views - a.v.views);

    const matchedCreators = terms.length
      ? R.creators.filter((c) => terms.some((t) => normalize(`${c.name} ${c.handle} ${c.primaryCategory}`).includes(t)))
      : [];
    const playlists = R.creators
      .flatMap((c) => creatorPlaylistsFor(c.id).map((p) => ({ p, c })))
      .filter(({ c }) => matchedCreators.includes(c))
      .map(({ p }) => p);

    return { videos: found.map((x) => x.v), creators: matchedCreators, playlists };
  },
  suggest(query, limit = 8) {
    const q = normalize(query.trim());
    if (!q) return [];
    const pool = new Set<string>();
    for (const c of R.creators) if (normalize(c.name).includes(q)) pool.add(c.name);
    for (const v of R.videos) {
      if (normalize(v.title).includes(q)) pool.add(v.title);
      for (const t of v.tags) if (normalize(t).startsWith(q)) pool.add(t);
    }
    return [...pool].slice(0, limit);
  },
};
