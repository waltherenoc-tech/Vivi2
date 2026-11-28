"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Copy, Eye, EyeOff, Loader2, Radio, RefreshCw, Square } from "lucide-react";
import { tr } from "@/lib/i18n";
import { authedFetch } from "@/lib/services/remote";
import { cn } from "@/lib/format";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";

interface Live {
  enabled: boolean;
  handle?: string;
  stream: { status: string; title: string; startedAt: string | null; playbackId: string | null; streamKey: string | null; rtmpUrl: string } | null;
  error?: string;
}

const card = "rounded-[var(--radius-card)] bg-charcoal p-5 ring-1 ring-steel";
const primary = "inline-flex h-10 items-center gap-2 rounded-full bg-volt px-5 text-sm font-semibold text-volt-ink disabled:opacity-60";
const ghost = "inline-flex h-9 items-center gap-2 rounded-full bg-graphite px-4 text-sm font-semibold hover:bg-steel disabled:opacity-60";

/** Studio → Live: stream key, server URL, title and status for broadcasting from OBS or a phone app. */
export function LivePanel() {
  const toast = useToast();
  const [s, setS] = useState<Live | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [showKey, setShowKey] = useState(false);

  const load = useCallback(async () => {
    const r = await authedFetch("/api/live/mine", { cache: "no-store" });
    const j = (await r.json()) as Live;
    setS(j);
    if (j.stream) setTitle(j.stream.title);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    load().catch(() => setS({ enabled: false, stream: null }));
    const t = setInterval(() => load().catch(() => {}), 15_000);
    return () => clearInterval(t);
  }, [load]);

  async function act(action: string, extra?: Record<string, unknown>) {
    setBusy(action);
    try {
      const r = await authedFetch("/api/live/mine", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
      const j = (await r.json()) as Live;
      if (!r.ok) throw new Error(j.error);
      setS(j);
      if (action === "title") toast(tr("Title saved"));
      if (action === "reset_key") toast(tr("New stream key created"));
    } catch {
      toast(tr("Something went wrong. Try again."));
    } finally {
      setBusy(null);
    }
  }

  function copy(text: string, what: string) {
    navigator.clipboard?.writeText(text).then(() => toast(tr("{what} copied", { what })));
  }

  if (!s) return <div className="space-y-3"><Skeleton className="h-28 w-full" /><Skeleton className="h-40 w-full" /></div>;

  if (s.error === "no_channel") return <div className={card}><p className="text-sm text-fog">{tr("Create your channel first by uploading a video.")}</p></div>;

  if (!s.enabled)
    return (
      <div className={card}>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Radio className="h-5 w-5" />{tr("Live streaming")}</h2>
        <p className="mt-2 text-sm text-fog">{tr("Live streaming turns on when the site's Mux keys are set up.")}</p>
      </div>
    );

  if (!s.stream)
    return (
      <div className={cn(card, "flex flex-col items-start gap-3")}>
        <span className="grid h-12 w-12 place-items-center rounded-full bg-lens text-white"><Radio className="h-6 w-6" /></span>
        <h2 className="text-lg font-semibold">{tr("Go live on Vivi2")}</h2>
        <p className="max-w-prose text-sm text-fog">{tr("Broadcast from OBS on your computer or from a streaming app on your phone. Your subscribers get notified, they can chat with you, and the recording is saved to your channel when you finish.")}</p>
        <button onClick={() => act("create")} disabled={busy !== null} className={primary}>
          {busy === "create" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radio className="h-4 w-4" />}{tr("Set up live streaming")}
        </button>
      </div>
    );

  const st = s.stream;
  const isLive = st.status === "active";
  return (
    <div className="space-y-4">
      <div className={cn(card, "flex flex-wrap items-center gap-3")}>
        {isLive ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-lens px-3 py-1 text-xs font-bold uppercase text-white"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />{tr("Live now")}</span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-graphite px-3 py-1 text-xs font-semibold text-fog"><span className="h-1.5 w-1.5 rounded-full bg-mist" />{tr("Offline")}</span>
        )}
        <p className="text-sm text-fog">{isLive ? tr("You're broadcasting. Viewers can watch and chat.") : tr("Start streaming from your app and you'll go live automatically.")}</p>
        <div className="ml-auto flex gap-2">
          {s.handle && <Link href={`/live/${s.handle}`} className={ghost}><Eye className="h-4 w-4" />{tr("Open live page")}</Link>}
          {isLive && (
            <button onClick={() => act("end")} disabled={busy !== null} className={ghost}>
              {busy === "end" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Square className="h-4 w-4" />}{tr("End broadcast")}
            </button>
          )}
        </div>
      </div>

      <div className={card}>
        <label htmlFor="live-title" className="text-sm font-semibold">{tr("Title")}</label>
        <div className="mt-2 flex gap-2">
          <input id="live-title" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} placeholder={tr("What's your live about?")} className="h-10 min-w-0 flex-1 rounded-xl bg-graphite px-3 text-sm outline-none ring-1 ring-steel focus:ring-paper" />
          <button onClick={() => act("title", { title })} disabled={busy !== null || title === st.title} className={primary}>
            {busy === "title" && <Loader2 className="h-4 w-4 animate-spin" />}{tr("Save")}
          </button>
        </div>
      </div>

      <div className={cn(card, "space-y-4")}>
        <h2 className="font-semibold">{tr("Stream settings")}</h2>
        <Field label={tr("Server URL")} value={st.rtmpUrl} onCopy={() => copy(st.rtmpUrl, tr("Server URL"))} />
        <Field
          label={tr("Stream key")}
          value={st.streamKey ?? ""}
          secret={!showKey}
          onCopy={() => copy(st.streamKey ?? "", tr("Stream key"))}
          extra={
            <>
              <button onClick={() => setShowKey((v) => !v)} aria-label={showKey ? tr("Hide") : tr("Show")} className="grid h-9 w-9 place-items-center rounded-full hover:bg-graphite">{showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
              <button onClick={() => { if (confirmReset()) act("reset_key"); }} disabled={busy !== null} aria-label={tr("Reset key")} title={tr("Reset key")} className="grid h-9 w-9 place-items-center rounded-full hover:bg-graphite">
                {busy === "reset_key" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              </button>
            </>
          }
        />
        <p className="text-xs text-fog">{tr("Never share your stream key. Anyone with it can broadcast on your channel. If it leaks, reset it.")}</p>
      </div>

      <div className={card}>
        <h2 className="font-semibold">{tr("How to go live")}</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-fog">
          <li>{tr("On a computer, install OBS Studio (free). On a phone, use an app like Larix Broadcaster or Streamlabs.")}</li>
          <li>{tr("In the app's stream settings choose “Custom” and paste the server URL and stream key above.")}</li>
          <li>{tr("Press “Start streaming”. In a few seconds you'll show as live here and your subscribers get notified.")}</li>
          <li>{tr("When you stop, the recording is published on your channel automatically.")}</li>
        </ol>
      </div>
    </div>
  );
}

function confirmReset() {
  return typeof window !== "undefined" && window.confirm(tr("Create a new stream key? The old one stops working right away."));
}

function Field({ label, value, secret, onCopy, extra }: { label: string; value: string; secret?: boolean; onCopy: () => void; extra?: React.ReactNode }) {
  return (
    <div>
      <p className="text-sm font-semibold">{label}</p>
      <div className="mt-1.5 flex items-center gap-1">
        <code className="min-w-0 flex-1 truncate rounded-xl bg-graphite px-3 py-2.5 text-sm">{secret ? "•".repeat(Math.min(24, value.length || 24)) : value}</code>
        <button onClick={onCopy} aria-label={tr("Copy")} title={tr("Copy")} className="grid h-9 w-9 place-items-center rounded-full hover:bg-graphite"><Copy className="h-4 w-4" /></button>
        {extra}
      </div>
    </div>
  );
}
