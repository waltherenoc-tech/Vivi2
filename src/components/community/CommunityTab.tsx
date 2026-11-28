"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Heart, ImagePlus, Loader2, MessageSquareText, Share2, Trash2, X } from "lucide-react";
import { tr } from "@/lib/i18n";
import { getSupabase } from "@/lib/supabase/client";
import { useSession } from "@/lib/store/session";
import { cn, timeAgo } from "@/lib/format";
import { shareLink } from "@/lib/share";
import { EmptyState } from "../ui/EmptyState";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";

interface Post { id: string; body: string; image_url: string | null; like_count: number; created_at: string }

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

/** Channel → Community: short posts with an optional picture that subscribers can like. */
export function CommunityTab({ channelId, channelName, handle, avatarUrl }: { channelId: string; channelName: string; handle: string; avatarUrl: string }) {
  const sb = getSupabase();
  const { user } = useSession();
  const toast = useToast();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const isOwner = Boolean(user && ownerId === user.id);

  const load = useCallback(async () => {
    if (!sb || !isUuid(channelId)) return setPosts([]);
    const [{ data }, { data: ch }] = await Promise.all([
      sb.from("community_posts").select("id, body, image_url, like_count, created_at").eq("channel_id", channelId).order("created_at", { ascending: false }).limit(50),
      sb.from("channels").select("owner_id").eq("id", channelId).maybeSingle(),
    ]);
    const list = (data ?? []) as Post[];
    setPosts(list);
    setOwnerId(ch?.owner_id ?? null);
    if (user && list.length) {
      const { data: mine } = await sb.from("post_likes").select("post_id").eq("user_id", user.id).in("post_id", list.map((p) => p.id));
      setLiked(new Set((mine ?? []).map((r: { post_id: string }) => r.post_id)));
    }
  }, [sb, channelId, user]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    load();
  }, [load]);

  async function toggleLike(p: Post) {
    if (!sb || !user) return toast(tr("Sign in to like posts"));
    const on = !liked.has(p.id);
    setLiked((s) => { const n = new Set(s); if (on) n.add(p.id); else n.delete(p.id); return n; });
    setPosts((xs) => xs?.map((x) => (x.id === p.id ? { ...x, like_count: Math.max(0, x.like_count + (on ? 1 : -1)) } : x)) ?? null);
    const { error } = on
      ? await sb.from("post_likes").insert({ post_id: p.id, user_id: user.id })
      : await sb.from("post_likes").delete().eq("post_id", p.id).eq("user_id", user.id);
    if (error) load();
  }

  async function remove(id: string) {
    if (!sb || !window.confirm(tr("Delete this post?"))) return;
    setPosts((xs) => xs?.filter((x) => x.id !== id) ?? null);
    await sb.from("community_posts").delete().eq("id", id);
  }

  if (posts === null) return <div className="max-w-2xl space-y-3"><Skeleton className="h-32 w-full" /><Skeleton className="h-32 w-full" /></div>;

  return (
    <div className="max-w-2xl space-y-4">
      {isOwner && <Composer channelId={channelId} onPosted={(p) => setPosts((xs) => [p, ...(xs ?? [])])} />}
      {posts.length === 0 && !isOwner && <EmptyState icon={MessageSquareText} title={tr("No posts yet")} body={tr("Updates, photos and announcements from this creator will appear here.")} />}
      {posts.map((p) => (
        <article key={p.id} className="rounded-[var(--radius-card)] bg-charcoal p-4 ring-1 ring-steel sm:p-5">
          <header className="flex items-center gap-3">
            {avatarUrl ? <Image src={avatarUrl} alt="" width={36} height={36} className="h-9 w-9 rounded-full object-cover" unoptimized /> : <span className="grid h-9 w-9 place-items-center rounded-full bg-lens text-sm font-bold text-white">{channelName[0]?.toUpperCase()}</span>}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{channelName}</p>
              <p className="text-xs text-fog">{timeAgo(p.created_at)}</p>
            </div>
            {isOwner && <button onClick={() => remove(p.id)} aria-label={tr("Delete")} className="grid h-9 w-9 place-items-center rounded-full text-fog hover:bg-graphite"><Trash2 className="h-4 w-4" /></button>}
          </header>
          {p.body && <p className="mt-3 whitespace-pre-line break-words text-[15px] leading-relaxed">{p.body}</p>}
          {p.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.image_url} alt="" loading="lazy" className="mt-3 max-h-[560px] w-full rounded-xl object-cover" />
          )}
          <footer className="mt-3 flex items-center gap-1">
            <button onClick={() => toggleLike(p)} aria-pressed={liked.has(p.id)} aria-label={tr("Like")} className={cn("inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold hover:bg-graphite", liked.has(p.id) && "text-[#ff1f8f]")}>
              <Heart className={cn("h-4 w-4", liked.has(p.id) && "fill-current")} />{p.like_count > 0 && p.like_count.toLocaleString()}
            </button>
            <button onClick={async () => { if ((await shareLink(`/channel/${handle}?tab=community`, channelName)) === "copied") toast(tr("Link copied")); }} aria-label={tr("Share")} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold hover:bg-graphite">
              <Share2 className="h-4 w-4" />
            </button>
          </footer>
        </article>
      ))}
    </div>
  );
}

function Composer({ channelId, onPosted }: { channelId: string; onPosted: (p: Post) => void }) {
  const sb = getSupabase();
  const { user } = useSession();
  const toast = useToast();
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  function pick(f: File | undefined) {
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(f.type)) return toast(tr("Use a JPG, PNG or WebP image"), { tone: "error" });
    if (f.size > 5 * 1024 * 1024) return toast(tr("Images can be up to 5 MB"), { tone: "error" });
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function post() {
    if (!sb || !user || (!body.trim() && !file)) return;
    setBusy(true);
    try {
      let image_url: string | null = null;
      if (file) {
        const path = `${user.id}/post-${Date.now()}.${file.type.split("/")[1].replace("jpeg", "jpg")}`;
        const up = await sb.storage.from("images").upload(path, file, { contentType: file.type });
        if (up.error) throw up.error;
        image_url = sb.storage.from("images").getPublicUrl(path).data.publicUrl;
      }
      const { data, error } = await sb.from("community_posts").insert({ channel_id: channelId, body: body.trim(), image_url }).select("id, body, image_url, like_count, created_at").single();
      if (error) throw error;
      onPosted(data as Post);
      setBody(""); setFile(null); setPreview(null);
      toast(tr("Posted to your community"));
    } catch {
      toast(tr("Couldn't post. Try again."), { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-[var(--radius-card)] bg-charcoal p-4 ring-1 ring-steel">
      <label htmlFor="post-body" className="sr-only">{tr("Write a post")}</label>
      <textarea id="post-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={3} placeholder={tr("Share an update with your subscribers…")} className="w-full resize-y rounded-xl bg-graphite p-3 text-[15px] outline-none ring-1 ring-steel focus:ring-paper" />
      {preview && (
        <div className="relative mt-2 inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="" className="max-h-48 rounded-xl" />
          <button onClick={() => { setFile(null); setPreview(null); }} aria-label={tr("Remove image")} className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white"><X className="h-4 w-4" /></button>
        </div>
      )}
      <div className="mt-2 flex items-center gap-2">
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => pick(e.target.files?.[0])} />
        <button onClick={() => input.current?.click()} className="inline-flex h-9 items-center gap-2 rounded-full px-3 text-sm font-semibold text-fog hover:bg-graphite hover:text-paper"><ImagePlus className="h-4 w-4" />{tr("Image")}</button>
        <span className="ml-auto text-xs tabular-nums text-mist">{body.length}/2000</span>
        <button onClick={post} disabled={busy || (!body.trim() && !file)} className="inline-flex h-9 items-center gap-2 rounded-full bg-volt px-4 text-sm font-semibold text-volt-ink disabled:opacity-50">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}{tr("Post")}
        </button>
      </div>
    </div>
  );
}
