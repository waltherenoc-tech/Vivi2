# Vivi2 — Watch. Create. Discover.

Phase 1 of the Vivi2 video platform: the complete viewer-facing frontend, built to plug into Supabase and Mux/Cloudflare Stream.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
```

Node 20+ required. Keys go in `.env.local` locally and in Vercel → Settings → Environment Variables (see `.env.example`).

| Variable | Where it's used | Turns on |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser | accounts, likes, comments, subscriptions, playlists, history, notifications, Studio |
| `SUPABASE_SECRET_KEY` | server only | creating videos and marking them ready |
| `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET` | server only | real uploads and streaming |
| `MUX_WEBHOOK_SECRET` | server only | videos go live even if the uploader closes the tab |
| `NEXT_PUBLIC_SHOW_DEMO_CONTENT` | browser | `false` hides the sample catalog |

Without keys the app runs in a clearly labeled demo mode.

## Going live (Phase 2)

1. **Database**: run `supabase/migrations/0001_schema.sql` once in Supabase → SQL Editor.
2. **Deploy** to Vercel with the variables above.
3. **Supabase → Authentication → URL Configuration**: set *Site URL* to your Vercel URL and add `https://<your-domain>/**` to *Redirect URLs* (confirmation and password-reset emails link there).
4. **Mux → Settings → Webhooks**: add `https://<your-domain>/api/webhooks/mux`, copy the signing secret into `MUX_WEBHOOK_SECRET`, redeploy.
5. Sign up, upload a short video, watch it in Vivi2 Studio go from *Processing* to *Live*.

## What works now

- **Home**: featured video with muted autoplay preview, recommendations (popular-first until you have watch signals), Shorts rail, ranked Trending, creator rail with Subscribe, recently uploaded, category chips with infinite scroll.
- **Watch** (`/watch/[id]`): custom player for HLS (hls.js) and MP4. Play/pause, seek with buffer + hover time, volume, speed, quality (HLS levels), picture-in-picture, fullscreen, keyboard shortcuts (Space/K, J/L, arrows, M, F, I). Like/dislike, subscribe, share, Watch Later, save to playlist, expandable description, threaded comments, Up next.
- **Shorts**: vertical 9:16 snap feed, autoplay when visible, captions toggle, like, comments sheet, share, follow, arrow-key navigation.
- **Channels** (`/channel/[handle]`): banner, avatar, verified badge, subscriber count, Videos (sort), Shorts, Playlists, About.
- **Search**: suggestions + recent searches in the header, results for videos/channels/playlists, filters (sort by relevance/newest/views, upload date, duration, category).
- **Library**: Subscriptions feed, History (grouped, remove, clear with confirmation), Watch Later, Liked, playlists (create/delete).
- **Upload**: validated form (file type/size, title, description, thumbnail, category, tags, visibility, audience), local preview, real Mux direct upload with progress and processing polling when configured.
- **Auth**: Supabase sign-in / sign-up / reset when configured; demo profile otherwise.
- Responsive from 320px: bottom navigation on mobile, rail sidebar on tablet, collapsible sidebar on desktop.

## Demo content

Thumbnails are from picsum.photos; playback uses public sample media (Blender open movies, Mux test streams). The watch page states when a sample clip stands in for a video.

## Phase 2 (done)

Supabase schema with RLS and triggers, real accounts with auto-created profile + channel, Mux direct uploads with webhook, real feed/watch/channel/Shorts pages, synced library, threaded comments, notifications, view counting and Vivi2 Studio (overview analytics, content management, channel customization).

## Next phases

See `docs/ARCHITECTURE.md` for the layer map and the planned Supabase schema with RLS. Order: Supabase schema + RLS → auth-protected routes → Mux webhooks + metadata persistence → Vivi2 Studio → server-side recommendations and notifications → full-text search.
