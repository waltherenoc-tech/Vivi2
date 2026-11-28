"use client";

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Radio, Send, Trash2 } from "lucide-react";
import { tr } from "@/lib/i18n";
import { getSupabase } from "@/lib/supabase/client";
import { useSession } from "@/lib/store/session";
import { cn, timeAgo } from "@/lib/format";
import { Player } from "../watch/Player";
import { SubscribeButton } from "../channel/SubscribeButton";
import { SupportButtons } from "../money/SupportButtons";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";

interface Channel { id: string; owner_id: string; handle: string; name: string; avatar_url: string | null; verified: boolean; subscriber_count: number }
interface Stream { status: string; title: string; playback_id: string | null; started_at: string | null }
interface Author { name: string; handle: string; avatar_url: string | null }
interface Msg { id: string; user_id: string; body: string; created_at: string; user: Author | null }

/** Live page: the broadcast (HLS from Mux) plus real-time chat. */
export function LiveView({ handle }: { handle: string }) {
  const sb = getSupabase();
  const [channel, setChannel] = useState<Channel | null | undefined>(undefined);
  const [stream, setStream] = useState<Stream | null>(null);

  useEffect(() => {
    if (!sb) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- demo mode has no live streams
      setChannel(null);
      return;
    }
    let off = false;
    (async () => {
      const cols = "id, owner_id, handle, name, avatar_url, verified, subscriber_count";
      let { data: ch } = await sb.from("channels").select(cols).eq("handle", handle).maybeSingle();
      if (!ch) {
        // Notifications link with the owner's profile handle, which can differ from the channel's.
        const { data: prof } = await sb.from("profiles").select("id").eq("handle", handle).maybeSingle();
        if (prof) ({ data: ch } = await sb.from("channels").select(cols).eq("owner_id", prof.id).maybeSingle());
      }
      if (off) return;
      setChannel((ch as Channel) ?? null);
      if (!ch) return;
      const { data: st } = await sb.from("live_streams").select("status, title, playback_id, started_at").eq("channel_id", ch.id).maybeSingle();
      if (!off) setStream((st as Stream) ?? null);
    })();
    return () => { off = true; };
  }, [sb, handle]);

  // Follow status changes (going live / ending) in real time, with a polling fallback.
  useEffect(() => {
    if (!sb || !channel) return;
    const refresh = async () => {
      const { data } = await sb.from("live_streams").select("status, title, playback_id, started_at").eq("channel_id", channel.id).maybeSingle();
      setStream((data as Stream) ?? null);
    };
    const sub = sb
      .channel(`live-status:${channel.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "live_streams", filter: `channel_id=eq.${channel.id}` }, () => refresh())
      .subscribe();
    const t = setInterval(refresh, 20_000);
    return () => { clearInterval(t); sb.removeChannel(sub); };
  }, [sb, channel]);

  if (channel === undefined) return <div className="mx-auto max-w-[1400px] p-4"><Skeleton className="aspect-video w-full" /></div>;
  if (channel === null) return <div className="mx-auto max-w-xl p-8 text-center text-fog">{tr("This channel doesn't exist.")}</div>;

  const live = stream?.status === "active" && stream.playback_id;
  return (
    <div className="mx-auto grid max-w-[1500px] gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        {live ? (
          <div className="theme-dark overflow-hidden rounded-[var(--radius-card)] bg-black">
            <Player source={{ kind: "hls", url: `https://stream.mux.com/${stream.playback_id}.m3u8`, isSample: false }} poster={`https://image.mux.com/${stream.playback_id}/thumbnail.webp?width=1280`} title={stream.title || channel.name} live />
          </div>
        ) : (
          <div className="theme-dark grid aspect-video place-items-center rounded-[var(--radius-card)] bg-black p-6 text-center text-paper">
            <div>
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-white/10"><Radio className="h-7 w-7" /></span>
              <p className="mt-3 text-lg font-semibold">{tr("{name} isn't live right now", { name: channel.name })}</p>
              <p className="mt-1 text-sm text-mist">{tr("Subscribe to get notified the next time they go live.")}</p>
            </div>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
              {live && <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-lens px-1.5 py-0.5 text-[11px] font-bold uppercase text-white"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />{tr("Live")}</span>}
              <span className="line-clamp-2">{stream?.title || channel.name}</span>
            </h1>
            {live && stream.started_at && <p className="mt-0.5 text-sm text-fog">{tr("Started {when}", { when: timeAgo(stream.started_at) })}</p>}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Link href={`/channel/${channel.handle}`} className="flex min-w-0 items-center gap-3">
            {channel.avatar_url ? <Image src={channel.avatar_url} alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover" unoptimized /> : <span className="grid h-10 w-10 place-items-center rounded-full bg-lens font-bold text-white">{channel.name[0]?.toUpperCase()}</span>}
            <span className="min-w-0">
              <span className="block truncate font-semibold">{channel.name}</span>
              <span className="block text-xs text-fog">{tr("{n} subscribers", { n: channel.subscriber_count.toLocaleString() })}</span>
            </span>
          </Link>
          <SubscribeButton creatorId={channel.id} creatorName={channel.name} />
          <SupportButtons channelId={channel.id} channelName={channel.name} />
        </div>
      </div>
      <LiveChat channel={channel} live={Boolean(live)} />
    </div>
  );
}

function LiveChat({ channel, live }: { channel: Channel; live: boolean }) {
  const sb = getSupabase();
  const { user, mode } = useSession();
  const toast = useToast();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const authors = useRef(new Map<string, Author | null>());
  const isOwner = user?.id === channel.owner_id;

  const add = useCallback((rows: Msg[]) => {
    setMsgs((cur) => {
      const seen = new Set(cur.map((m) => m.id));
      const next = [...cur, ...rows.filter((r) => !seen.has(r.id))].sort((a, b) => a.created_at.localeCompare(b.created_at));
      return next.slice(-200);
    });
  }, []);

  useEffect(() => {
    if (!sb) return;
    let last = "";
    const fetchNew = async () => {
      let q = sb.from("live_messages").select("id, user_id, body, created_at, user:profiles(name, handle, avatar_url)").eq("channel_id", channel.id).order("created_at", { ascending: false }).limit(50);
      if (last) q = q.gt("created_at", last);
      const { data } = await q;
      const rows = ((data ?? []) as unknown as Msg[]).reverse();
      rows.forEach((r) => authors.current.set(r.user_id, r.user));
      if (rows.length) last = rows[rows.length - 1].created_at;
      add(rows);
    };
    fetchNew();
    const sub = sb
      .channel(`live-chat:${channel.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "live_messages", filter: `channel_id=eq.${channel.id}` }, async (p) => {
        const row = p.new as Omit<Msg, "user">;
        if (!authors.current.has(row.user_id)) {
          const { data } = await sb.from("profiles").select("name, handle, avatar_url").eq("id", row.user_id).maybeSingle();
          authors.current.set(row.user_id, (data as Author) ?? null);
        }
        add([{ ...row, user: authors.current.get(row.user_id) ?? null }]);
        if (row.created_at > last) last = row.created_at;
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "live_messages" }, (p) => {
        const id = (p.old as { id?: string }).id;
        if (id) setMsgs((cur) => cur.filter((m) => m.id !== id));
      })
      .subscribe();
    // Polling fallback in case real-time delivery isn't enabled on the project.
    const t = setInterval(fetchNew, live ? 4000 : 30_000);
    return () => { clearInterval(t); sb.removeChannel(sub); };
  }, [sb, channel.id, add, live]);

  useEffect(() => {
    const el = box.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 120) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!sb || !user || !body) return;
    setSending(true);
    const { data, error } = await sb.from("live_messages").insert({ channel_id: channel.id, user_id: user.id, body }).select("id, user_id, body, created_at").single();
    setSending(false);
    if (error) return toast(live ? tr("Couldn't send your message.") : tr("Chat opens when the live starts."));
    setText("");
    add([{ ...(data as Omit<Msg, "user">), user: { name: user.name, handle: user.handle ?? "", avatar_url: user.avatarUrl ?? null } }]);
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }

  async function remove(id: string) {
    if (!sb) return;
    setMsgs((cur) => cur.filter((m) => m.id !== id));
    await sb.from("live_messages").delete().eq("id", id);
  }

  return (
    <aside className="flex h-[70vh] min-h-[420px] flex-col overflow-hidden rounded-[var(--radius-card)] bg-charcoal ring-1 ring-steel lg:sticky lg:top-20 lg:h-[calc(100vh-7rem)]">
      <div className="border-b border-steel px-4 py-3 font-semibold">{tr("Live chat")}</div>
      <div ref={box} className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3" aria-live="polite">
        {msgs.length === 0 && <p className="pt-8 text-center text-sm text-fog">{live ? tr("Say hi to start the conversation.") : tr("Chat opens when the live starts.")}</p>}
        {msgs.map((m) => (
          <div key={m.id} className="group flex gap-2.5 text-sm">
            {m.user?.avatar_url ? <Image src={m.user.avatar_url} alt="" width={24} height={24} className="mt-0.5 h-6 w-6 shrink-0 rounded-full object-cover" unoptimized /> : <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-graphite text-[11px] font-bold">{(m.user?.name ?? "?")[0]?.toUpperCase()}</span>}
            <p className="min-w-0 flex-1 break-words">
              <span className={cn("mr-1.5 font-semibold", m.user_id === channel.owner_id ? "text-lens" : "text-fog")}>{m.user?.name ?? tr("Someone")}</span>
              {m.body}
            </p>
            {(isOwner || m.user_id === user?.id) && (
              <button onClick={() => remove(m.id)} aria-label={tr("Delete")} className="h-6 w-6 shrink-0 place-items-center rounded-full text-fog opacity-0 hover:bg-graphite group-hover:opacity-100 focus-visible:opacity-100 grid"><Trash2 className="h-3.5 w-3.5" /></button>
            )}
          </div>
        ))}
      </div>
      {user && mode === "supabase" ? (
        <form onSubmit={send} className="flex items-center gap-2 border-t border-steel p-3">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} disabled={!live} placeholder={live ? tr("Chat…") : tr("Chat opens when the live starts.")} aria-label={tr("Chat message")} className="h-10 min-w-0 flex-1 rounded-full bg-graphite px-4 text-sm outline-none ring-1 ring-steel focus:ring-paper disabled:opacity-60" />
          <button disabled={!live || sending || !text.trim()} aria-label={tr("Send")} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lens text-white disabled:opacity-50"><Send className="h-4 w-4" /></button>
        </form>
      ) : (
        <div className="border-t border-steel p-3 text-center text-sm">
          <Link href="/sign-in" className="font-semibold underline">{tr("Sign in to chat")}</Link>
        </div>
      )}
    </aside>
  );
}
