"use client";
/**
 * Offline downloads that stay inside the app.
 * Video files are stored in the app's private IndexedDB, not in the device's
 * Files or Photos app, and are played back from there without internet.
 */
import { useSyncExternalStore } from "react";
import { authedFetch } from "../services/remote";

export interface DownloadMeta {
  id: string;
  title: string;
  creatorName: string;
  durationSec: number;
  bytes: number;
  savedAt: string;
}
interface DownloadRecord extends DownloadMeta {
  video: Blob;
  thumb?: Blob;
}
export type Progress = { phase: "preparing" } | { phase: "downloading"; pct: number } | { phase: "saving" };

const DB = "vivi2-offline";
const STORE = "downloads";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

// ---- tiny store so every screen updates when a download finishes ----
let metas: DownloadMeta[] = [];
let loaded = false;
const active = new Map<string, Progress>();
let snapshot = { metas, active: new Map(active), loaded };
const listeners = new Set<() => void>();
function emit() {
  snapshot = { metas, active: new Map(active), loaded };
  listeners.forEach((l) => l());
}
async function refresh() {
  try {
    const all = await tx<DownloadRecord[]>("readonly", (s) => s.getAll() as IDBRequest<DownloadRecord[]>);
    metas = all
      .map(({ id, title, creatorName, durationSec, bytes, savedAt }) => ({ id, title, creatorName, durationSec, bytes, savedAt }))
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch {
    metas = [];
  }
  loaded = true;
  emit();
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!loaded && typeof indexedDB !== "undefined") refresh();
  return () => listeners.delete(cb);
}
const server = { metas: [] as DownloadMeta[], active: new Map<string, Progress>(), loaded: false };
export function useDownloads() {
  return useSyncExternalStore(subscribe, () => snapshot, () => server);
}

export async function getDownload(id: string) {
  return tx<DownloadRecord | undefined>("readonly", (s) => s.get(id) as IDBRequest<DownloadRecord | undefined>);
}
export async function removeDownload(id: string) {
  await tx("readwrite", (s) => s.delete(id));
  await refresh();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchWithProgress(url: string, onPct: (pct: number) => void, expected?: number | null): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error("download_failed");
  const total = Number(res.headers.get("content-length")) || expected || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    if (total) onPct(Math.min(99, Math.round((got / total) * 100)));
  }
  return new Blob(chunks as BlobPart[], { type: "video/mp4" });
}

/** Downloads a Vivi2 video into the app. Resolves when it is playable offline. */
export async function downloadVideo(v: { id: string; title: string; creatorName: string; durationSec: number; thumbnailUrl?: string }) {
  if (active.has(v.id)) return;
  active.set(v.id, { phase: "preparing" });
  emit();
  try {
    // Ask the browser not to clear these files when space runs low.
    navigator.storage?.persist?.().catch(() => {});

    let info: { state?: string; url?: string; bytes?: number | null; error?: string } = {};
    for (let i = 0; i < 120; i++) {
      const r = await authedFetch(`/api/videos/${v.id}/download`, { cache: "no-store" });
      info = await r.json().catch(() => ({ error: "bad_response" }));
      if (!r.ok || info.error) throw new Error(info.error ?? "download_failed");
      if (info.state === "ready") break;
      await sleep(5000); // Mux is creating the MP4; usually under a minute
    }
    if (info.state !== "ready" || !info.url) throw new Error("timeout");

    if (info.bytes && navigator.storage?.estimate) {
      const { quota = 0, usage = 0 } = await navigator.storage.estimate();
      if (quota && quota - usage < info.bytes * 1.1) throw new Error("no_space");
    }

    active.set(v.id, { phase: "downloading", pct: 0 });
    emit();
    const video = await fetchWithProgress(info.url, (pct) => {
      active.set(v.id, { phase: "downloading", pct });
      emit();
    }, info.bytes);
    let thumb: Blob | undefined;
    if (v.thumbnailUrl) thumb = await fetch(v.thumbnailUrl).then((r) => (r.ok ? r.blob() : undefined)).catch(() => undefined);

    active.set(v.id, { phase: "saving" });
    emit();
    const rec: DownloadRecord = { id: v.id, title: v.title, creatorName: v.creatorName, durationSec: v.durationSec, bytes: video.size, savedAt: new Date().toISOString(), video, thumb };
    await tx("readwrite", (s) => s.put(rec));
  } finally {
    active.delete(v.id);
    await refresh();
  }
}

export const DOWNLOAD_ERRORS: Record<string, string> = {
  not_configured: "Downloads need the video host to be connected.",
  not_downloadable: "This video can't be downloaded.",
  not_found: "This video isn't available.",
  unauthorized: "Sign in to download videos.",
  premium_required: "Downloads are part of Vivi2 Premium.",
  no_space: "Not enough space on this device.",
  timeout: "The download took too long to prepare. Try again in a few minutes.",
};

export function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(n < 100 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}
