"use client";


import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { isReal } from "@/lib/data/registry";
import { getSupabase } from "@/lib/supabase/client";
import { ChevronDown, Flag, ListFilter, ThumbsUp } from "lucide-react";
import type { Comment, Reply } from "@/lib/types";
import { useLibrary } from "@/lib/store/library";
import { useSession } from "@/lib/store/session";
import { cn, formatCount, timeAgo } from "@/lib/format";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";
import { ReportDialog } from "../moderation/ReportDialog";

const MAX = 2000;

function Composer({ placeholder, onSubmit, onCancel, autoFocus }: { placeholder: string; onSubmit: (t: string) => void; onCancel?: () => void; autoFocus?: boolean }) {
  const { user } = useSession();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(Boolean(autoFocus));
  if (!user)
    return (
      <div className="flex items-center gap-3 rounded-xl border border-steel bg-charcoal px-4 py-3 text-sm text-fog">
        <span className="flex-1">{tr("Sign in to join the conversation.")}</span>
        <Link href="/sign-in" className="rounded-full bg-paper px-4 py-1.5 font-semibold text-ink">{tr("Sign in")}</Link>
      </div>
    );
  const t = text.trim();
  return (
    <form
      className="flex gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!t) return;
        onSubmit(t);
        setText("");
        setFocused(false);
      }}
    >
      <Avatar name={user.name} size={36} />
      <div className="flex-1">
        <textarea
          value={text}
          autoFocus={autoFocus}
          onFocus={() => setFocused(true)}
          onChange={(e) => setText(e.target.value.slice(0, MAX))}
          rows={focused ? 2 : 1}
          placeholder={placeholder}
          aria-label={placeholder}
          className="w-full resize-none border-b border-steel bg-transparent pb-1.5 text-[15px] placeholder:text-mist focus:border-paper focus:outline-none"
        />
        {focused && (
          <div className="mt-2 flex items-center justify-end gap-2">
            <span className="mr-auto text-xs text-mist">{text.length}/{MAX}</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => { setText(""); setFocused(false); onCancel?.(); }}>{tr("Cancel")}</Button>
            <Button type="submit" variant="primary" size="sm" disabled={!t}>{tr("Comment")}</Button>
          </div>
        )}
      </div>
    </form>
  );
}

function Body({ c, onReply }: { c: Comment | Reply; onReply?: () => void }) {
  const { likedComments, toggleCommentLike } = useLibrary();
  const liked = likedComments.includes(c.id);
  const [reporting, setReporting] = useState(false);
  return (
    <div className="min-w-0 flex-1">
      <p className="text-[13px]">
        <span className={cn("font-semibold", c.isCreator && "rounded-full bg-graphite px-2 py-0.5")}>@{c.authorHandle}</span>
        <time className="ml-2 text-mist" suppressHydrationWarning>{timeAgo(c.createdAt)}</time>
      </p>
      <p className="mt-1 whitespace-pre-wrap break-words text-[14px] leading-relaxed">{c.body}</p>
      <div className="mt-1 flex items-center gap-1 text-xs text-fog">
        <button onClick={() => toggleCommentLike(c.id)} aria-pressed={liked} aria-label={tr("Like comment")} className="flex items-center gap-1.5 rounded-full px-2 py-1.5 hover:bg-graphite">
          <ThumbsUp className={cn("h-4 w-4", liked && "fill-volt text-volt")} />
          {formatCount(c.likes + (liked ? 1 : 0)) || ""}
        </button>
        {onReply && <button onClick={onReply} className="rounded-full px-3 py-1.5 font-semibold hover:bg-graphite">{tr("Reply")}</button>}
        {isReal(c.id) && (
          <button onClick={() => setReporting(true)} aria-label={tr("Report comment")} className="ml-auto grid h-8 w-8 place-items-center rounded-full text-mist hover:bg-graphite hover:text-paper">
            <Flag className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {reporting && <ReportDialog open={reporting} onClose={() => setReporting(false)} target={{ commentId: c.id }} />}
    </div>
  );
}

function Thread({ comment, onAddReply }: { comment: Comment; onAddReply: (body: string) => void }) {
  const [replying, setReplying] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <li className="flex gap-3">
      <Avatar name={comment.author} size={36} />
      <div className="min-w-0 flex-1">
        <Body c={comment} onReply={() => setReplying(true)} />
        {replying && (
          <div className="mt-2">
            <Composer placeholder={tr("Add a reply")} autoFocus onCancel={() => setReplying(false)} onSubmit={(t) => { onAddReply(t); setReplying(false); setOpen(true); }} />
          </div>
        )}
        {comment.replies.length > 0 && (
          <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-1 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-volt hover:bg-graphite">
            <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
            {comment.replies.length} {comment.replies.length === 1 ? "reply" : "replies"}
          </button>
        )}
        {open && (
          <ul className="mt-2 space-y-4">
            {comment.replies.map((r) => (
              <li key={r.id} className="flex gap-3">
                <Avatar name={r.author} size={26} />
                <Body c={r} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

type Row = { id: string; parent_id: string | null; body: string; like_count: number; created_at: string; user_id: string; profiles: { name: string; handle: string } | null };

function toThreads(rows: Row[], creatorOwnerId?: string): Comment[] {
  const top = rows.filter((r) => !r.parent_id);
  const mk = (r: Row) => ({ id: r.id, author: r.profiles?.name ?? "Vivi2 user", authorHandle: r.profiles?.handle ?? "user", body: r.body, likes: r.like_count, createdAt: r.created_at, isCreator: r.user_id === creatorOwnerId });
  return top.map((t) => ({
    ...mk(t),
    videoId: "",
    replies: rows.filter((r) => r.parent_id === t.id).sort((a, b) => a.created_at.localeCompare(b.created_at)).map(mk),
  }));
}

export function Comments({ initial, total, videoId, ownerId }: { initial: Comment[]; total: number; videoId: string; ownerId?: string }) {
  const { user, mode } = useSession();
  const toast = useToast();
  const [items, setItems] = useState(initial);
  const sb = mode === "supabase" && isReal(videoId) ? getSupabase() : null;

  useEffect(() => {
    if (!sb) return;
    let alive = true;
    sb.from("comments")
      .select("id, parent_id, body, like_count, created_at, user_id, profiles(name, handle)")
      .eq("video_id", videoId)
      .order("created_at", { ascending: false })
      .limit(300)
      .then(({ data }) => alive && data && setItems(toThreads(data as unknown as Row[], ownerId)));
    return () => {
      alive = false;
    };
  }, [sb, videoId, ownerId]);

  async function post(body: string, parentId?: string) {
    if (!user) return null;
    if (sb) {
      const { data, error } = await sb.from("comments").insert({ video_id: videoId, user_id: user.id, body, parent_id: parentId ?? null }).select("id, created_at").single();
      if (error || !data) {
        toast(tr("Couldn't post your comment. Try again."), { tone: "error" });
        return null;
      }
      return { id: data.id as string, createdAt: data.created_at as string };
    }
    return { id: `local-${Date.now()}`, createdAt: new Date().toISOString() };
  }
  const [sort, setSort] = useState<"top" | "newest">("top");
  const sorted = [...items].sort((a, b) => (sort === "top" ? b.likes - a.likes : b.createdAt.localeCompare(a.createdAt)));
  const me = user ? { author: user.name, authorHandle: user.handle } : null;

  return (
    <section aria-label={tr("Comments")} className="mt-6">
      <div className="mb-5 flex items-center gap-6">
        <h2 className="font-display text-xl font-bold">{formatCount(sb ? items.reduce((n, c) => n + 1 + c.replies.length, 0) : total + items.length - initial.length)} {tr("comments")}</h2>
        <button onClick={() => setSort((s) => (s === "top" ? "newest" : "top"))} className="flex items-center gap-2 rounded-full px-2 py-1 text-sm font-semibold hover:bg-graphite">
          <ListFilter className="h-4 w-4" /> {sort === "top" ? tr("Top comments") : tr("Newest first")}
        </button>
      </div>
      <Composer
        placeholder={tr("Add a comment")}
        onSubmit={async (body) => {
          if (!me) return;
          const saved = await post(body);
          if (!saved) return;
          setItems((xs) => [{ id: saved.id, videoId, body, likes: 0, createdAt: saved.createdAt, replies: [], ...me }, ...xs]);
          setSort("newest");
          toast(sb ? tr("Comment posted") : tr("Comment posted on this device"));
        }}
      />
      <ul className="mt-7 space-y-6">
        {sorted.map((c) => (
          <Thread
            key={c.id}
            comment={c}
            onAddReply={async (body) => {
              if (!me) return;
              const saved = await post(body, c.id);
              if (!saved) return;
              setItems((xs) => xs.map((x) => (x.id === c.id ? { ...x, replies: [...x.replies, { id: saved.id, body, likes: 0, createdAt: saved.createdAt, ...me }] } : x)));
            }}
          />
        ))}
      </ul>
    </section>
  );
}
