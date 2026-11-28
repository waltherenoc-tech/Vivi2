# Vivi2 — Videos that feel alive

A video platform for creators: upload videos and Shorts, grow subscribers, and earn with Vivi2 Premium ($5.99/month or $59.99/year). Next.js + Supabase + Mux + Stripe, deployed on Vercel. Installable as an app on iPhone and Android.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

Keys go in `.env.local` locally and in Vercel → Settings → Environment Variables (see `.env.example`).

| Variable | Where | Turns on |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser | accounts, likes, comments, subscriptions, playlists, history, notifications, Studio |
| `SUPABASE_SECRET_KEY` | server | creating videos, Premium status |
| `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET` | server | uploads, streaming, offline downloads |
| `MUX_WEBHOOK_SECRET` | server (optional) | videos go live even if the uploader closes the tab |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | server | Vivi2 Premium payments |

## Going live

1. **Database**: paste `supabase/setup.sql` in Supabase → SQL Editor → Run (once).
2. **Deploy** to Vercel with the variables above.
3. **Supabase → Authentication → URL Configuration**: Site URL = your Vercel URL; add `https://<your-domain>/**` to Redirect URLs.
4. **Stripe → Webhooks**: endpoint `https://<your-domain>/api/webhooks/stripe` with `checkout.session.completed` and `customer.subscription.created/updated/deleted`; put the signing secret in `STRIPE_WEBHOOK_SECRET`. Turn on the Customer portal in Stripe → Settings → Billing.
5. Sign up, upload a short video, and watch it go from *Processing* to *Live* in Vivi2 Studio.

## What works now

- **Home**: featured video with muted autoplay preview, recommendations, Shorts rail, Trending, creator rail with Subscribe, recently uploaded, category chips.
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
