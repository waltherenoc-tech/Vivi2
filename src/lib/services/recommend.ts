/**
 * First-pass recommender. It is a transparent weighted score, not machine learning:
 *
 *   score = interest(category)       from watch history, watch duration and likes
 *         + subscription boost       if the viewer follows the creator
 *         + popularity               log-scaled views
 *         + freshness                decays over ~2 weeks
 *         - already watched penalty
 *
 * Signals currently come from this device (local library store). In Phase 12 the
 * same function runs on rows from watch_history / likes / subscriptions.
 */
import type { Category, Video } from "../types";

export interface ViewerSignals {
  history: { videoId: string; watchedSec: number; at: number }[];
  liked: string[];
  disliked: string[];
  subscriptions: string[]; // creator ids
  hidden: string[];
}

export function hasSignals(s: ViewerSignals) {
  return s.history.length > 0 || s.liked.length > 0 || s.subscriptions.length > 0;
}

export function categoryAffinity(signals: ViewerSignals, all: Video[]): Map<Category, number> {
  const byId = new Map(all.map((v) => [v.id, v]));
  const aff = new Map<Category, number>();
  const bump = (c: Category, w: number) => aff.set(c, (aff.get(c) ?? 0) + w);
  for (const h of signals.history) {
    const v = byId.get(h.videoId);
    if (!v) continue;
    const completion = Math.min(1, h.watchedSec / Math.max(60, v.durationSec));
    bump(v.category, 1 + 2 * completion);
  }
  for (const id of signals.liked) {
    const v = byId.get(id);
    if (v) bump(v.category, 3);
  }
  for (const id of signals.disliked) {
    const v = byId.get(id);
    if (v) bump(v.category, -2);
  }
  return aff;
}

export function recommend(all: Video[], signals: ViewerSignals, opts: { limit?: number; excludeId?: string; now?: number } = {}): Video[] {
  const { limit = 12, excludeId, now = Date.now() } = opts;
  const aff = categoryAffinity(signals, all);
  const maxAff = Math.max(1, ...aff.values());
  const watched = new Set(signals.history.map((h) => h.videoId));
  const subs = new Set(signals.subscriptions);
  const hidden = new Set(signals.hidden);

  return all
    .filter((v) => v.id !== excludeId && !hidden.has(v.id) && !signals.disliked.includes(v.id))
    .map((v) => {
      const ageDays = (now - new Date(v.publishedAt).getTime()) / 86_400_000;
      const score =
        3 * ((aff.get(v.category) ?? 0) / maxAff) +
        (subs.has(v.creatorId) ? 1.5 : 0) +
        0.35 * Math.log10(v.views + 10) +
        1.2 * Math.exp(-ageDays / 14) -
        (watched.has(v.id) ? 2 : 0);
      return { v, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.v);
}

/** Related videos for the watch page: same creator / category / shared tags first. */
export function related(all: Video[], current: Video, signals: ViewerSignals, limit = 14): Video[] {
  const tags = new Set(current.tags);
  const base = recommend(all, signals, { limit: all.length, excludeId: current.id });
  return base
    .map((v, rank) => {
      const shared = v.tags.filter((t) => tags.has(t)).length;
      const s =
        (v.creatorId === current.creatorId ? 3 : 0) +
        (v.category === current.category ? 2.5 : 0) +
        shared * 1.5 -
        rank * 0.05;
      return { v, s };
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.v);
}
