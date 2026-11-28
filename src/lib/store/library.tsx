"use client";

/**
 * Viewer library: subscriptions, likes, history, watch later, playlists, recent searches.
 * Persisted to localStorage on this device until Supabase tables take over in Phase 8–12.
 * The API is deliberately the same shape a server-backed version would expose.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Playlist } from "../types";
import type { ViewerSignals } from "../services/recommend";
import { isReal } from "../data/registry";
import { getSupabase } from "../supabase/client";
import { pullLibrary, pushOps } from "../services/userdata";
import { useSession } from "./session";

interface HistoryEntry {
  videoId: string;
  watchedSec: number;
  at: number;
}

interface LibraryState {
  subscriptions: string[];
  liked: string[];
  disliked: string[];
  watchLater: string[];
  history: HistoryEntry[];
  hidden: string[];
  playlists: Playlist[];
  recentSearches: string[];
  likedComments: string[];
  readNotifications: string[];
  sidebarCollapsed: boolean;
}

const EMPTY: LibraryState = {
  subscriptions: [],
  liked: [],
  disliked: [],
  watchLater: [],
  history: [],
  hidden: [],
  playlists: [],
  recentSearches: [],
  likedComments: [],
  readNotifications: [],
  sidebarCollapsed: false,
};

const KEY = "vivi2.library.v1";

function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((x) => x !== id) : [id, ...list];
}

function makeApi(set: (fn: (s: LibraryState) => LibraryState) => void) {
  return {
    toggleSubscription: (creatorId: string) => set((s) => ({ ...s, subscriptions: toggle(s.subscriptions, creatorId) })),
    toggleLike: (videoId: string) =>
      set((s) => ({ ...s, liked: toggle(s.liked, videoId), disliked: s.disliked.filter((x) => x !== videoId) })),
    toggleDislike: (videoId: string) =>
      set((s) => ({ ...s, disliked: toggle(s.disliked, videoId), liked: s.liked.filter((x) => x !== videoId) })),
    toggleWatchLater: (videoId: string) => set((s) => ({ ...s, watchLater: toggle(s.watchLater, videoId) })),
    removeWatchLater: (videoId: string) => set((s) => ({ ...s, watchLater: s.watchLater.filter((x) => x !== videoId) })),
    recordWatch: (videoId: string, watchedSec: number) =>
      set((s) => {
        const prev = s.history.find((h) => h.videoId === videoId);
        const entry = { videoId, watchedSec: Math.max(prev?.watchedSec ?? 0, watchedSec), at: Date.now() };
        return { ...s, history: [entry, ...s.history.filter((h) => h.videoId !== videoId)].slice(0, 200) };
      }),
    removeHistory: (videoId: string) => set((s) => ({ ...s, history: s.history.filter((h) => h.videoId !== videoId) })),
    clearHistory: () => set((s) => ({ ...s, history: [] })),
    hideVideo: (videoId: string) => set((s) => ({ ...s, hidden: [videoId, ...s.hidden] })),
    unhideVideo: (videoId: string) => set((s) => ({ ...s, hidden: s.hidden.filter((x) => x !== videoId) })),
    createPlaylist: (name: string, firstVideoId?: string): string => {
      const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `pl-${Date.now().toString(36)}`;
      set((s) => ({
        ...s,
        playlists: [{ id, name: name.trim().slice(0, 80), videoIds: firstVideoId ? [firstVideoId] : [], createdAt: new Date().toISOString(), ownerId: "me" }, ...s.playlists],
      }));
      return id;
    },
    deletePlaylist: (id: string) => set((s) => ({ ...s, playlists: s.playlists.filter((p) => p.id !== id) })),
    togglePlaylistItem: (playlistId: string, videoId: string) =>
      set((s) => ({
        ...s,
        playlists: s.playlists.map((p) => (p.id === playlistId ? { ...p, videoIds: toggle(p.videoIds, videoId) } : p)),
      })),
    addRecentSearch: (q: string) =>
      set((s) => {
        const t = q.trim();
        if (!t) return s;
        return { ...s, recentSearches: [t, ...s.recentSearches.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 8) };
      }),
    removeRecentSearch: (q: string) => set((s) => ({ ...s, recentSearches: s.recentSearches.filter((x) => x !== q) })),
    toggleCommentLike: (commentId: string) => set((s) => ({ ...s, likedComments: toggle(s.likedComments, commentId) })),
    markNotificationsRead: (ids: string[]) =>
      set((s) => ({ ...s, readNotifications: [...new Set([...s.readNotifications, ...ids])] })),
    setSidebarCollapsed: (v: boolean) => set((s) => ({ ...s, sidebarCollapsed: v })),
  };
}

type LibraryApi = ReturnType<typeof makeApi>;
type LibraryCtx = LibraryState & LibraryApi & { hydrated: boolean; signals: ViewerSignals };

const Ctx = createContext<LibraryCtx | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LibraryState>(EMPTY);
  const [hydrated, setHydrated] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from storage
      if (raw) setState({ ...EMPTY, ...JSON.parse(raw) });
    } catch {
      /* storage unavailable: keep in-memory state */
    }
    loaded.current = true;
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* quota or privacy mode */
    }
  }, [state]);

  const set = useCallback((fn: (s: LibraryState) => LibraryState) => setState(fn), []);
  const base = useMemo(() => makeApi(set), [set]);

  // ---- Supabase sync for signed-in users (real content only) ----
  const { user, mode } = useSession();
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const sb = mode === "supabase" ? getSupabase() : null;
  const uid = user && sb ? user.id : null;

  useEffect(() => {
    if (!uid || !sb || !hydrated) return;
    let alive = true;
    pullLibrary(sb, uid).then((r) => {
      if (!alive) return;
      const keepLocal = (xs: string[]) => xs.filter((id) => !isReal(id));
      setState((s) => ({
        ...s,
        subscriptions: [...r.subscriptions, ...keepLocal(s.subscriptions)],
        liked: [...r.liked, ...keepLocal(s.liked)],
        disliked: [...r.disliked, ...keepLocal(s.disliked)],
        watchLater: [...r.watchLater, ...keepLocal(s.watchLater)],
        history: [...r.history, ...s.history.filter((h) => !isReal(h.videoId))].sort((a, b) => b.at - a.at),
        playlists: [...r.playlists, ...s.playlists.filter((p) => !isReal(p.id))],
        likedComments: [...r.likedComments, ...keepLocal(s.likedComments)],
      }));
    }).catch(() => {});
    return () => {
      alive = false;
    };
  }, [uid, sb, hydrated]);

  const api = useMemo(() => {
    if (!uid || !sb) return base;
    const push = pushOps(sb, uid);
    const cur = () => stateRef.current;
    return {
      ...base,
      toggleSubscription: (id: string) => {
        const on = !cur().subscriptions.includes(id);
        base.toggleSubscription(id);
        if (isReal(id)) push.subscribe(id, on);
      },
      toggleLike: (id: string) => {
        const on = !cur().liked.includes(id);
        base.toggleLike(id);
        if (isReal(id)) push.like(id, on ? 1 : null);
      },
      toggleDislike: (id: string) => {
        const on = !cur().disliked.includes(id);
        base.toggleDislike(id);
        if (isReal(id)) push.like(id, on ? -1 : null);
      },
      toggleWatchLater: (id: string) => {
        const on = !cur().watchLater.includes(id);
        base.toggleWatchLater(id);
        if (isReal(id)) push.later(id, on);
      },
      removeWatchLater: (id: string) => {
        base.removeWatchLater(id);
        if (isReal(id)) push.later(id, false);
      },
      recordWatch: (id: string, sec: number) => {
        base.recordWatch(id, sec);
        if (isReal(id)) push.history(id, sec);
      },
      removeHistory: (id: string) => {
        base.removeHistory(id);
        if (isReal(id)) push.removeHistory(id);
      },
      clearHistory: () => {
        base.clearHistory();
        push.clearHistory();
      },
      createPlaylist: (name: string, firstVideoId?: string) => {
        const id = base.createPlaylist(name);
        if (isReal(id)) {
          push.createPlaylist(id, name.trim().slice(0, 80)).then(() => firstVideoId && isReal(firstVideoId) && push.playlistItem(id, firstVideoId, true));
        }
        if (firstVideoId) base.togglePlaylistItem(id, firstVideoId);
        return id;
      },
      deletePlaylist: (id: string) => {
        base.deletePlaylist(id);
        if (isReal(id)) push.deletePlaylist(id);
      },
      togglePlaylistItem: (pid: string, vid: string) => {
        const on = !cur().playlists.find((p) => p.id === pid)?.videoIds.includes(vid);
        base.togglePlaylistItem(pid, vid);
        if (isReal(pid) && isReal(vid)) push.playlistItem(pid, vid, on);
      },
      toggleCommentLike: (id: string) => {
        const on = !cur().likedComments.includes(id);
        base.toggleCommentLike(id);
        if (isReal(id)) push.commentLike(id, on);
      },
    };
  }, [base, uid, sb]);

  const value = useMemo<LibraryCtx>(
    () => ({
      ...state,
      ...api,
      hydrated,
      signals: {
        history: state.history,
        liked: state.liked,
        disliked: state.disliked,
        subscriptions: state.subscriptions,
        hidden: state.hidden,
      },
    }),
    [state, api, hydrated],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLibrary() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLibrary must be used inside <LibraryProvider>");
  return v;
}
