"use client";


import { tr } from "@/lib/i18n";
import Link from "next/link";
import { ArrowDownToLine, CheckCircle2, Loader2 } from "lucide-react";
import type { Video } from "@/lib/types";
import { DOWNLOAD_ERRORS, downloadVideo, useDownloads } from "@/lib/offline/downloads";
import { usePremium } from "@/lib/billing/usePremium";
import { useToast } from "../ui/Toast";

const pill = "inline-flex h-9 shrink-0 items-center whitespace-nowrap gap-2 rounded-full bg-graphite px-3.5 text-sm font-semibold hover:bg-steel";

/** Saves a Vivi2-hosted video inside the app so it plays without internet. */
export function DownloadButton({ video, creatorName }: { video: Video; creatorName: string }) {
  const { metas, active } = useDownloads();
  const toast = useToast();
  const saved = metas.some((m) => m.id === video.id);
  const progress = active.get(video.id);
  const premium = usePremium();

  if (saved)
    return (
      <Link href="/downloads" className={pill}>
        <CheckCircle2 className="h-[18px] w-[18px] text-volt" /> {tr("Downloaded")}
      </Link>
    );
  if (progress)
    return (
      <span className={pill} role="status" aria-live="polite">
        <Loader2 className="h-[18px] w-[18px] animate-spin text-volt" />
        {progress.phase === "preparing" ? tr("Preparing…") : progress.phase === "saving" ? tr("Saving…") : `${progress.pct}%`}
      </span>
    );
  if (premium.enabled && !premium.premium)
    return (
      <Link href="/premium" className={pill} title={tr("Downloads are part of Vivi2 Premium")}>
        <ArrowDownToLine className="h-[18px] w-[18px]" /> {tr("Download")}
        <span className="rounded-full bg-volt px-1.5 py-px text-[11px] font-bold text-volt-ink">{tr("Premium")}</span>
      </Link>
    );
  return (
    <button
      className={pill}
      onClick={async () => {
        toast(tr("Downloading. You can keep watching."));
        try {
          await downloadVideo({ id: video.id, title: video.title, creatorName, durationSec: video.durationSec, thumbnailUrl: video.thumbnailUrl });
          toast(tr("Saved to Downloads. It plays without internet."));
        } catch (e) {
          toast(DOWNLOAD_ERRORS[(e as Error).message] ?? "Download failed. Check your connection and try again.", { tone: "error" });
        }
      }}
    >
      <ArrowDownToLine className="h-[18px] w-[18px]" /> {tr("Download")}
    </button>
  );
}
