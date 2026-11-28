# Vivi2 architecture

## Layers

| Layer | Folder | Today (Phase 1) | Next |
|---|---|---|---|
| UI routes | `src/app/*` | All navigation routes render and work | Studio (`/studio/*`) in Phase 11 |
| Components | `src/components/*` | Layout, video, watch, shorts, channel, search, library, upload | — |
| Catalog service | `src/lib/services/catalog.ts` | `CatalogService` backed by `src/lib/data/demo-catalog.ts` | Supabase implementation of the same interface |
| Recommendations | `src/lib/services/recommend.ts` | Transparent weighted score from on-device signals | Same function on `watch_history` / `likes` / `subscriptions` rows |
| Viewer library | `src/lib/store/library.tsx` | localStorage (subscriptions, likes, history, watch later, playlists, recent searches) | Supabase tables, same API |
| Session | `src/lib/store/session.tsx` | Supabase Auth when env is set, otherwise a labeled demo profile | Server-side session checks + protected routes |
| Streaming | `src/lib/streaming/*` | `PlaybackRef` → `PlaybackSource` resolver (Mux, Cloudflare, demo). Mux direct uploads via `/api/uploads` when `MUX_TOKEN_*` is set | Webhooks to mark assets ready, signed playback |

## Rules that hold in every phase

- Components never import demo data for reads that a database will serve; they go through `catalog`.
  (Exception: the recommender currently receives the full demo list; in Phase 12 it moves server-side.)
- Secrets live only in server code (`*.server.ts`, route handlers). The browser only ever sees the Supabase anon key and public playback IDs.
- Large files go straight from the browser to the streaming provider via a one-time upload URL. They never pass through our server or the database.
- Demo behaviour is always labeled in the UI (demo playback note, demo-mode upload banner, demo profile badge).

## Planned Supabase schema (Phase 8)

```
profiles(id uuid pk → auth.users, handle citext unique, name, avatar_url, created_at)
channels(id uuid pk, owner_id → profiles, handle citext unique, name, description, banner_url, avatar_url, verified bool, links jsonb, created_at)
categories(id smallint pk, name unique)
videos(id uuid pk, channel_id → channels, title varchar(100), description varchar(5000), category_id → categories,
       visibility enum('public','unlisted','private'), status enum('draft','processing','ready','errored'),
       made_for_kids bool, provider enum('mux','cloudflare'), provider_asset_id, playback_id, duration_sec,
       thumbnail_url, views bigint default 0, published_at, created_at, updated_at)
video_tags(video_id → videos, tag citext, pk(video_id, tag))
likes(user_id → profiles, video_id → videos, value smallint check (value in (-1,1)), created_at, pk(user_id, video_id))
comments(id uuid pk, video_id → videos, user_id → profiles, parent_id → comments null, body varchar(2000), created_at)
subscriptions(subscriber_id → profiles, channel_id → channels, created_at, pk(subscriber_id, channel_id))
playlists(id uuid pk, owner_id → profiles, name varchar(80), visibility, created_at)
playlist_items(playlist_id → playlists, video_id → videos, position int, pk(playlist_id, video_id))
watch_history(user_id → profiles, video_id → videos, watched_sec int, updated_at, pk(user_id, video_id))
watch_later(user_id → profiles, video_id → videos, created_at, pk(user_id, video_id))
notifications(id uuid pk, user_id → profiles, kind, actor_id, video_id, comment_id, read_at, created_at)
reports(id uuid pk, reporter_id → profiles, video_id null, comment_id null, reason, status, created_at)
video_stats_daily(video_id → videos, day date, views int, watch_sec bigint, pk(video_id, day))
```

Indexes: `videos(channel_id, published_at desc)`, `videos(category_id, published_at desc) where visibility='public' and status='ready'`,
a `tsvector` GIN index on title/description/tags for search, `comments(video_id, created_at)`, `notifications(user_id, read_at, created_at desc)`.

RLS: public read for public + ready videos; owners read/write their own channels, videos, playlists, history, likes and subscriptions;
`auth.uid()` must match `user_id` / `owner_id` on every write.
