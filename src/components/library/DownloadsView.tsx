"use client";


import { tr } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { ArrowDownToLine, Play, Trash2, WifiOff, X } from "lucide-react";
import { formatBytes, getDownload, removeDownload, useDownloads, type DownloadMeta } from "@/lib/offline/downloads";
import { formatDuration } from "@/lib/format";
import { EmptyState } from "../ui/EmptyState";
import { Skeleton } from "../ui/Skeleton";

/** Object URL for a stored blob, revoked when the component goes away. */
function useBlobUrl(id: string, field: "video" | "thumb") {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let u: string | undefined;
    let alive = true;
    getDownload(id).then((r) => {
      const b = r?.[field];
      if (alive && b) setUrl((u = URL.createObjectURL(b)));
    });
    return () => {
      alive = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [id, field]);
  return url;
}

function Thumb({ id }: { id: string }) {
  const src = useBlobUrl(id, "thumb");
  return (
    <span className="relative block aspect-video w-[42%] max-w-[260px] shrink-0 overflow-hidden rounded-xl bg-charcoal">
      {/* eslint-disable-next-line @next/next/no-img-element -- local blob, no optimisation possible */}
      {src && <img src={src} alt="" className="h-full w-full object-cover" />}
      <span className="absolute inset-0 grid place-items-center opacity-0 transition-opacity group-hover:opacity-100"><Play className="h-8 w-8 fill-paper" /></span>
    </span>
  );
}

function OfflinePlayer({ meta, onClose }: { meta: DownloadMeta; onClose: () => void }) {
  const src = useBlobUrl(meta.id, "video");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal aria-label={meta.title} className="theme-dark fixed inset-0 z-[70] flex flex-col bg-black pt-[env(safe-area-inset-top)]">
      <div className="flex items-center gap-2 px-2 py-2">
        <button onClick={onClose} aria-label={tr("Close")} className="grid h-10 w-10 place-items-center rounded-full hover:bg-graphite"><X className="h-5 w-5" /></button>
        <p className="line-clamp-1 flex-1 text-sm font-semibold">{meta.title}</p>
      </div>
      <div className="grid flex-1 place-items-center">
        {src && (
          <video
            src={src}
            controls
            autoPlay
            playsInline
            {...{ "x-webkit-airplay": "allow" }}
            className="max-h-full w-full bg-black"
          />
        )}
      </div>
      <p className="px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-2 text-xs text-fog">{meta.creatorName} {tr("· saved on this device")}</p>
    </div>
  );
}

export function DownloadsView() {
  const { metas, active, loaded } = useDownloads();
  const [playing, setPlaying] = useState<DownloadMeta | null>(null);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const set = () => setOnline(navigator.onLine);
    set();
    window.addEventListener("online", set);
    window.addEventListener("offline", set);
    return () => {
      window.removeEventListener("online", set);
      window.removeEventListener("offline", set);
    };
  }, []);
  const total = metas.reduce((n, m) => n + m.bytes, 0);

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-10 pt-6 sm:px-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[34px] font-extrabold leading-none tracking-[-0.04em]">{tr("Downloads")}</h1>
          <p className="mt-2 text-fog">{tr("Videos saved inside Vivi2 on this device. They play without internet.")}</p>
        </div>
        {metas.length > 0 && <p className="text-sm text-fog">{metas.length} {metas.length === 1 ? "video" : "videos"} · {formatBytes(total)}</p>}
      </header>

      {!online && (
        <p className="mb-5 flex items-center gap-2 rounded-xl border border-steel bg-charcoal px-4 py-3 text-sm"><WifiOff className="h-4 w-4 text-volt" />{tr("You're offline. Your downloads still play.")}</p>
      )}

      {[...active.keys()].length > 0 && <p className="mb-4 text-sm text-fog">{active.size} {tr("downloading…")}</p>}

      {!loaded ? (
        <div className="space-y-4">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-24 w-full" />)}</div>
      ) : metas.length === 0 ? (
        <EmptyState icon={ArrowDownToLine} title={tr("No downloads yet")} body={tr("Open a video uploaded to Vivi2 and tap Download. It's saved here so you can watch it without internet.")} />
      ) : (
        <ul className="space-y-4">
          {metas.map((m) => (
            <li key={m.id} className="flex items-start gap-3">
              <button onClick={() => setPlaying(m)} className="group flex min-w-0 flex-1 gap-3 text-left sm:gap-4">
                <Thumb id={m.id} />
                <span className="min-w-0 flex-1 py-0.5">
                  <span className="line-clamp-2 font-semibold leading-snug">{m.title}</span>
                  <span className="mt-1 block text-[13px] text-fog">{m.creatorName}</span>
                  <span className="mt-0.5 block text-[13px] text-fog">{m.durationSec > 0 ? `${formatDuration(m.durationSec)} · ` : ""}{formatBytes(m.bytes)}</span>
                </span>
              </button>
              <button
                onClick={() => { if (confirm(`Remove "${m.title}" from this device?`)) removeDownload(m.id); }}
                aria-label={tr("Remove {title} from downloads", { title: m.title })}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-fog hover:bg-graphite hover:text-paper"
              >
                <Trash2 className="h-[18px] w-[18px]" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {playing && <OfflinePlayer meta={playing} onClose={() => setPlaying(null)} />}
    </div>
  );
}
