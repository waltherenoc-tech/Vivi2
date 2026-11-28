import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Metadata } from "next";

/** Public, read-only lookups for link previews (anon key; Row Level Security applies). */
function anon() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

const clip = (s: string, n = 180) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export async function videoMeta(id: string): Promise<Metadata | null> {
  const sb = anon();
  if (!sb || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data: v } = await sb.from("videos").select("title, description, thumbnail_url, playback_id, is_short, channels(name)").eq("id", id).maybeSingle();
  if (!v) return null;
  const ch = (v.channels as unknown as { name: string } | null)?.name;
  const image = v.thumbnail_url ?? (v.playback_id ? `https://image.mux.com/${v.playback_id}/thumbnail.jpg?width=1200&height=630&fit_mode=smartcrop` : undefined);
  const description = clip((v.description || "").split("\n")[0] || (ch ? `${ch} · Vivi2` : "Vivi2"));
  return {
    title: v.title,
    description,
    openGraph: { title: v.title, description, type: "video.other", images: image ? [{ url: image, width: 1200, height: 630 }] : undefined },
    twitter: { card: "summary_large_image", title: v.title, description, images: image ? [image] : undefined },
  };
}

export async function channelMeta(handle: string, live = false): Promise<Metadata | null> {
  const sb = anon();
  if (!sb) return null;
  const { data: c } = await sb.from("channels").select("id, name, description, avatar_url, banner_url, subscriber_count").eq("handle", handle.toLowerCase()).maybeSingle();
  if (!c) return null;
  let image = c.banner_url ?? c.avatar_url ?? undefined;
  let title = c.name;
  if (live) {
    const { data: s } = await sb.from("live_streams").select("status, title, playback_id").eq("channel_id", c.id).maybeSingle();
    title = s?.status === "active" ? `\u{1F534} ${s.title || c.name}` : `${c.name} · Live`;
    if (s?.status === "active" && s.playback_id) image = `https://image.mux.com/${s.playback_id}/thumbnail.jpg?width=1200&height=630&fit_mode=smartcrop`;
  }
  const description = clip(c.description || `${c.subscriber_count.toLocaleString()} subscribers · Vivi2`);
  return {
    title,
    description,
    openGraph: { title, description, type: "profile", images: image ? [image] : undefined },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: image ? [image] : undefined },
  };
}
