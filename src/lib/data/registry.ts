/**
 * In-memory content registry shared by the whole client.
 * Holds only real content loaded from Supabase (no invented channels or videos). Components subscribe through
 * useCatalogVersion() so they re-render when real content arrives.
 */
import type { Creator, Short, Video } from "../types";

export const registry = {
  videos: [] as Video[],
  shorts: [] as Short[],
  creators: [] as Creator[],
};

let version = 0;
const listeners = new Set<() => void>();

function upsert<T extends { id: string }>(list: T[], items: T[]) {
  for (const it of items) {
    const i = list.findIndex((x) => x.id === it.id);
    if (i >= 0) list[i] = it;
    else list.unshift(it);
  }
}

export function addContent({ videos = [], shorts = [], creators = [] }: { videos?: Video[]; shorts?: Short[]; creators?: Creator[] }) {
  upsert(registry.creators, creators);
  upsert(registry.videos, videos);
  upsert(registry.shorts, shorts);
  // Real content first, newest first.
  registry.videos.sort((a, b) => Number(isReal(b.id)) - Number(isReal(a.id)) || b.publishedAt.localeCompare(a.publishedAt));
  registry.shorts.sort((a, b) => Number(isReal(b.id)) - Number(isReal(a.id)) || b.publishedAt.localeCompare(a.publishedAt));
  version++;
  listeners.forEach((l) => l());
}

export function removeVideo(id: string) {
  registry.videos = registry.videos.filter((v) => v.id !== id);
  registry.shorts = registry.shorts.filter((s) => s.id !== id);
  version++;
  listeners.forEach((l) => l());
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** True for rows that live in the database (uuid ids) rather than the demo catalog. */
export const isReal = (id: string) => UUID.test(id);

export function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
export const getVersion = () => version;
