/**
 * Domain types shared by the UI and the data layer.
 * They mirror the planned Supabase schema (Phase 8) so the demo catalog can be
 * swapped for database queries without touching components.
 */

export const CATEGORIES = [
  "Music",
  "Gaming",
  "Podcasts",
  "Technology",
  "Entertainment",
  "Sports",
  "Education",
  "News",
  "Lifestyle",
  "Travel",
  "Comedy",
] as const;

export type Category = (typeof CATEGORIES)[number];

export type Visibility = "public" | "unlisted" | "private";

/** Reference to a video asset held by a streaming provider. */
export type PlaybackRef =
  | { provider: "demo"; kind: "mp4" | "hls"; url: string }
  | { provider: "mux"; playbackId: string }
  | { provider: "cloudflare"; videoUid: string; customerCode: string }
;

export interface SocialLink {
  label: string;
  url: string;
}

export interface Creator {
  id: string;
  handle: string; // without "@"
  name: string;
  verified: boolean;
  subscribers: number;
  description: string;
  joinedAt: string; // ISO date
  location: string;
  avatarUrl: string;
  bannerUrl: string;
  links: SocialLink[];
  primaryCategory: Category;
}

export interface Video {
  id: string;
  title: string;
  description: string;
  creatorId: string;
  category: Category;
  tags: string[];
  durationSec: number;
  views: number;
  likes: number;
  commentCount: number;
  publishedAt: string; // ISO
  thumbnailUrl: string;
  playback: PlaybackRef;
  visibility: Visibility;
}

export interface Short {
  id: string;
  caption: string;
  creatorId: string;
  views: number;
  likes: number;
  commentCount: number;
  publishedAt: string;
  posterUrl: string;
  playback: PlaybackRef;
  /** Spoken-word captions, shown when the viewer turns CC on. */
  captions?: string[];
}

export interface Comment {
  id: string;
  videoId: string;
  author: string;
  authorHandle: string;
  body: string;
  likes: number;
  createdAt: string;
  isCreator?: boolean;
  replies: Reply[];
}

export interface Reply {
  id: string;
  author: string;
  authorHandle: string;
  body: string;
  likes: number;
  createdAt: string;
  isCreator?: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  videoIds: string[];
  createdAt: string;
  ownerId: string; // creator id or "me"
}

export interface Notification {
  id: string;
  kind: "upload" | "subscriber" | "reply" | "engagement";
  text: string;
  href: string;
  createdAt: string;
  actorCreatorId?: string;
  thumbnailUrl?: string;
}
