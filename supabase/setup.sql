-- =====================================================================
-- Vivi2 — database schema (Phase 2)
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run once on a new project.
-- =====================================================================

create extension if not exists citext;
create extension if not exists pg_trgm;

-- ---------- enums ----------
do $$ begin
  create type visibility as enum ('public', 'unlisted', 'private');
exception when duplicate_object then null; end $$;
do $$ begin
  create type video_status as enum ('draft', 'uploading', 'processing', 'ready', 'errored');
exception when duplicate_object then null; end $$;
do $$ begin
  create type notification_kind as enum ('upload', 'subscriber', 'reply', 'engagement');
exception when duplicate_object then null; end $$;

-- ---------- helper: updated_at ----------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ---------- profiles (1:1 with auth.users) ----------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  handle      citext unique not null check (handle ~ '^[a-z0-9_.]{3,30}$'),
  name        text not null check (char_length(name) between 1 and 60),
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- ---------- channels (one per profile for now) ----------
create table public.channels (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null unique references public.profiles(id) on delete cascade,
  handle       citext unique not null check (handle ~ '^[a-z0-9_.]{3,30}$'),
  name         text not null check (char_length(name) between 1 and 60),
  description  text not null default '' check (char_length(description) <= 1000),
  avatar_url   text,
  banner_url   text,
  links        jsonb not null default '[]'::jsonb,
  verified     boolean not null default false,
  subscriber_count integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger channels_touch before update on public.channels for each row execute function public.touch_updated_at();

-- ---------- categories ----------
create table public.categories (
  id   smallint primary key,
  name text unique not null
);
insert into public.categories (id, name) values
  (1,'Music'),(2,'Gaming'),(3,'Podcasts'),(4,'Technology'),(5,'Entertainment'),(6,'Sports'),
  (7,'Education'),(8,'News'),(9,'Lifestyle'),(10,'Travel'),(11,'Comedy')
on conflict do nothing;

-- ---------- videos ----------
create table public.videos (
  id                 uuid primary key default gen_random_uuid(),
  channel_id         uuid not null references public.channels(id) on delete cascade,
  title              text not null check (char_length(title) between 1 and 100),
  description        text not null default '' check (char_length(description) <= 5000),
  category_id        smallint references public.categories(id),
  is_short           boolean not null default false,
  visibility         visibility not null default 'public',
  status             video_status not null default 'draft',
  made_for_kids      boolean not null default false,
  provider           text not null default 'mux' check (provider in ('mux','cloudflare')),
  provider_upload_id text,
  provider_asset_id  text,
  playback_id        text,
  duration_sec       integer check (duration_sec >= 0),
  thumbnail_url      text,
  view_count         bigint not null default 0,
  like_count         integer not null default 0,
  comment_count      integer not null default 0,
  published_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  search             tsvector generated always as (
                       setweight(to_tsvector('simple', coalesce(title,'')), 'A') ||
                       setweight(to_tsvector('simple', coalesce(description,'')), 'C')
                     ) stored
);
create trigger videos_touch before update on public.videos for each row execute function public.touch_updated_at();
create index videos_channel_idx   on public.videos (channel_id, published_at desc);
create index videos_feed_idx      on public.videos (published_at desc) where visibility = 'public' and status = 'ready';
create index videos_category_idx  on public.videos (category_id, published_at desc) where visibility = 'public' and status = 'ready';
create index videos_search_idx    on public.videos using gin (search);
create index videos_title_trgm    on public.videos using gin (title gin_trgm_ops);
create unique index videos_upload_idx on public.videos (provider_upload_id) where provider_upload_id is not null;

create table public.video_tags (
  video_id uuid not null references public.videos(id) on delete cascade,
  tag      citext not null check (char_length(tag) between 1 and 30),
  primary key (video_id, tag)
);
create index video_tags_tag_idx on public.video_tags (tag);

-- ---------- engagement ----------
create table public.likes (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  video_id   uuid not null references public.videos(id) on delete cascade,
  value      smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (user_id, video_id)
);
create index likes_video_idx on public.likes (video_id);

create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  video_id   uuid not null references public.videos(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  parent_id  uuid references public.comments(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 2000),
  like_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger comments_touch before update on public.comments for each row execute function public.touch_updated_at();
create index comments_video_idx  on public.comments (video_id, created_at desc) where parent_id is null;
create index comments_parent_idx on public.comments (parent_id, created_at);

create table public.comment_likes (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  comment_id uuid not null references public.comments(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, comment_id)
);

create table public.subscriptions (
  subscriber_id uuid not null references public.profiles(id) on delete cascade,
  channel_id    uuid not null references public.channels(id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (subscriber_id, channel_id)
);
create index subscriptions_channel_idx on public.subscriptions (channel_id);

-- ---------- library ----------
create table public.playlists (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  visibility visibility not null default 'private',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger playlists_touch before update on public.playlists for each row execute function public.touch_updated_at();
create index playlists_owner_idx on public.playlists (owner_id, created_at desc);

create table public.playlist_items (
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  video_id    uuid not null references public.videos(id) on delete cascade,
  position    integer not null default 0,
  added_at    timestamptz not null default now(),
  primary key (playlist_id, video_id)
);

create table public.watch_history (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  video_id    uuid not null references public.videos(id) on delete cascade,
  watched_sec integer not null default 0 check (watched_sec >= 0),
  updated_at  timestamptz not null default now(),
  primary key (user_id, video_id)
);
create index watch_history_user_idx on public.watch_history (user_id, updated_at desc);

create table public.watch_later (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  video_id   uuid not null references public.videos(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, video_id)
);

-- ---------- notifications, reports, analytics ----------
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kind        notification_kind not null,
  actor_id    uuid references public.profiles(id) on delete set null,
  video_id    uuid references public.videos(id) on delete cascade,
  comment_id  uuid references public.comments(id) on delete cascade,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  video_id    uuid references public.videos(id) on delete cascade,
  comment_id  uuid references public.comments(id) on delete cascade,
  reason      text not null check (char_length(reason) between 3 and 500),
  status      text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at  timestamptz not null default now(),
  check (video_id is not null or comment_id is not null)
);

create table public.video_stats_daily (
  video_id  uuid not null references public.videos(id) on delete cascade,
  day       date not null,
  views     integer not null default 0,
  watch_sec bigint not null default 0,
  primary key (video_id, day)
);

-- =====================================================================
-- Triggers: keep counters and notifications in sync
-- =====================================================================

-- New auth user → profile + channel
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base text := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)), '[^a-zA-Z0-9_.]', '', 'g'));
  h    text;
  n    text := coalesce(nullif(new.raw_user_meta_data->>'name',''), split_part(new.email,'@',1));
begin
  if char_length(base) < 3 then base := base || 'user'; end if;
  h := left(base, 24);
  while exists (select 1 from public.profiles where handle = h) loop
    h := left(base, 24) || floor(random()*100000)::text;
  end loop;
  insert into public.profiles (id, handle, name) values (new.id, h, left(n, 60));
  insert into public.channels (owner_id, handle, name) values (new.id, h, left(n, 60));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Subscriber count + notification
create or replace function public.on_subscription_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update channels set subscriber_count = subscriber_count + 1 where id = new.channel_id;
    insert into notifications (user_id, kind, actor_id)
      select owner_id, 'subscriber', new.subscriber_id from channels where id = new.channel_id and owner_id <> new.subscriber_id;
    return new;
  else
    update channels set subscriber_count = greatest(0, subscriber_count - 1) where id = old.channel_id;
    return old;
  end if;
end $$;
create trigger subscriptions_count after insert or delete on public.subscriptions
  for each row execute function public.on_subscription_change();

-- Like count (only +1 likes are counted)
create or replace function public.on_like_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE','DELETE') and old.value = 1 then
    update videos set like_count = greatest(0, like_count - 1) where id = old.video_id;
  end if;
  if tg_op in ('INSERT','UPDATE') and new.value = 1 then
    update videos set like_count = like_count + 1 where id = new.video_id;
  end if;
  return coalesce(new, old);
end $$;
create trigger likes_count after insert or update or delete on public.likes
  for each row execute function public.on_like_change();

-- Comment count + reply notification
create or replace function public.on_comment_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update videos set comment_count = comment_count + 1 where id = new.video_id;
    if new.parent_id is not null then
      insert into notifications (user_id, kind, actor_id, video_id, comment_id)
        select c.user_id, 'reply', new.user_id, new.video_id, new.id
        from comments c where c.id = new.parent_id and c.user_id <> new.user_id;
    end if;
    return new;
  else
    update videos set comment_count = greatest(0, comment_count - 1) where id = old.video_id;
    return old;
  end if;
end $$;
create trigger comments_count after insert or delete on public.comments
  for each row execute function public.on_comment_change();

create or replace function public.on_comment_like_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update comments set like_count = like_count + 1 where id = new.comment_id; return new;
  else update comments set like_count = greatest(0, like_count - 1) where id = old.comment_id; return old; end if;
end $$;
create trigger comment_likes_count after insert or delete on public.comment_likes
  for each row execute function public.on_comment_like_change();

-- When a video becomes public + ready for the first time → notify subscribers
create or replace function public.on_video_published() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'ready' and new.visibility = 'public'
     and (old.status is distinct from 'ready' or old.visibility is distinct from 'public')
     and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end $$;
create trigger videos_publish before update on public.videos
  for each row execute function public.on_video_published();

create or replace function public.notify_upload() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.published_at is not null and old.published_at is null then
    insert into notifications (user_id, kind, actor_id, video_id)
      select s.subscriber_id, 'upload', ch.owner_id, new.id
      from subscriptions s join channels ch on ch.id = new.channel_id
      where s.channel_id = new.channel_id;
  end if;
  return new;
end $$;
create trigger videos_notify after update on public.videos
  for each row execute function public.notify_upload();

-- View counting: callable by anyone, only increments
create or replace function public.record_view(p_video uuid, p_watched_sec integer default 0) returns void
language plpgsql security definer set search_path = public as $$
begin
  update videos set view_count = view_count + 1 where id = p_video and status = 'ready' and visibility <> 'private';
  insert into video_stats_daily (video_id, day, views, watch_sec)
    values (p_video, current_date, 1, greatest(0, least(p_watched_sec, 86400)))
    on conflict (video_id, day) do update set views = video_stats_daily.views + 1,
      watch_sec = video_stats_daily.watch_sec + excluded.watch_sec;
end $$;
grant execute on function public.record_view(uuid, integer) to anon, authenticated;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles          enable row level security;
alter table public.channels          enable row level security;
alter table public.categories        enable row level security;
alter table public.videos            enable row level security;
alter table public.video_tags        enable row level security;
alter table public.likes             enable row level security;
alter table public.comments          enable row level security;
alter table public.comment_likes     enable row level security;
alter table public.subscriptions     enable row level security;
alter table public.playlists         enable row level security;
alter table public.playlist_items    enable row level security;
alter table public.watch_history     enable row level security;
alter table public.watch_later       enable row level security;
alter table public.notifications     enable row level security;
alter table public.reports           enable row level security;
alter table public.video_stats_daily enable row level security;

-- helper: is the current user the owner of this channel?
create or replace function public.owns_channel(p_channel uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from channels where id = p_channel and owner_id = auth.uid())
$$;

-- helper: can the current user see this video?
create or replace function public.can_view_video(p_video uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from videos v
    where v.id = p_video
      and ((v.status = 'ready' and v.visibility in ('public','unlisted')) or public.owns_channel(v.channel_id))
  )
$$;

-- profiles: public read, owner update
create policy "profiles readable" on public.profiles for select using (true);
create policy "profiles self update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- channels: public read, owner update (verified + counters can't be changed by owner: column grants below)
create policy "channels readable" on public.channels for select using (true);
create policy "channels owner update" on public.channels for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
revoke update on public.channels from authenticated;
grant update (name, description, avatar_url, banner_url, links) on public.channels to authenticated;

-- categories: read only
create policy "categories readable" on public.categories for select using (true);

-- videos: ready public/unlisted readable by anyone; owners see and manage all of theirs
create policy "videos readable" on public.videos for select
  using ((status = 'ready' and visibility in ('public','unlisted')) or public.owns_channel(channel_id));
create policy "videos owner insert" on public.videos for insert with check (public.owns_channel(channel_id));
create policy "videos owner update" on public.videos for update using (public.owns_channel(channel_id)) with check (public.owns_channel(channel_id));
create policy "videos owner delete" on public.videos for delete using (public.owns_channel(channel_id));
-- owners may edit metadata only; status/playback/counters are set by the server
revoke update on public.videos from authenticated;
grant update (title, description, category_id, visibility, made_for_kids, thumbnail_url, is_short) on public.videos to authenticated;

create policy "tags readable" on public.video_tags for select using (public.can_view_video(video_id));
create policy "tags owner write" on public.video_tags for all
  using (exists (select 1 from videos v where v.id = video_id and public.owns_channel(v.channel_id)))
  with check (exists (select 1 from videos v where v.id = video_id and public.owns_channel(v.channel_id)));

-- likes: users manage their own; counts are public via videos.like_count
create policy "likes own read" on public.likes for select using (user_id = auth.uid());
create policy "likes own write" on public.likes for all using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_view_video(video_id));

-- comments: readable on viewable videos; authors manage theirs; channel owner can delete on their videos
create policy "comments readable" on public.comments for select using (public.can_view_video(video_id));
create policy "comments own insert" on public.comments for insert with check (user_id = auth.uid() and public.can_view_video(video_id));
create policy "comments own update" on public.comments for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "comments delete" on public.comments for delete
  using (user_id = auth.uid() or exists (select 1 from videos v where v.id = video_id and public.owns_channel(v.channel_id)));
revoke update on public.comments from authenticated;
grant update (body) on public.comments to authenticated;

create policy "comment likes own" on public.comment_likes for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- subscriptions: users manage their own; channel owners can see who subscribed
create policy "subs read" on public.subscriptions for select using (subscriber_id = auth.uid() or public.owns_channel(channel_id));
create policy "subs own insert" on public.subscriptions for insert with check (subscriber_id = auth.uid());
create policy "subs own delete" on public.subscriptions for delete using (subscriber_id = auth.uid());

-- playlists: public ones readable; owners manage
create policy "playlists read" on public.playlists for select using (visibility <> 'private' or owner_id = auth.uid());
create policy "playlists own write" on public.playlists for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "playlist items read" on public.playlist_items for select
  using (exists (select 1 from playlists p where p.id = playlist_id and (p.visibility <> 'private' or p.owner_id = auth.uid())));
create policy "playlist items own write" on public.playlist_items for all
  using (exists (select 1 from playlists p where p.id = playlist_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from playlists p where p.id = playlist_id and p.owner_id = auth.uid()) and public.can_view_video(video_id));

-- private lists
create policy "history own" on public.watch_history for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "later own"   on public.watch_later   for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- notifications: own only; can mark read
create policy "notifications own read" on public.notifications for select using (user_id = auth.uid());
create policy "notifications own update" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications own delete" on public.notifications for delete using (user_id = auth.uid());
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- reports: anyone signed in can file; only they can see their own
create policy "reports own insert" on public.reports for insert with check (reporter_id = auth.uid());
create policy "reports own read"   on public.reports for select using (reporter_id = auth.uid());

-- analytics: channel owners only
create policy "stats owner read" on public.video_stats_daily for select
  using (exists (select 1 from videos v where v.id = video_id and public.owns_channel(v.channel_id)));

-- =====================================================================
-- Storage: public bucket for thumbnails, avatars and banners (images only, 5 MB)
-- Files go in a folder named after the user's id: <uid>/<file>
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "images public read" on storage.objects for select using (bucket_id = 'images');
create policy "images own upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images own update" on storage.objects for update to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
-- Vivi2 Premium ($5.99/month or $59.99/year via Stripe).
-- Separate from public.subscriptions (that table is channel followers).
-- Rows are written only by the server (Stripe webhook, service role).
-- Each user can read their own row; nobody can write it from the browser.
-- Safe to run more than once.


create table if not exists public.premium_subscriptions (
  user_id                uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id     text unique,
  stripe_subscription_id text unique,
  status                 text not null default 'none',
  plan                   text,            -- 'month' or 'year'
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  updated_at             timestamptz not null default now()
);

alter table public.premium_subscriptions enable row level security;

drop policy if exists "read own premium" on public.premium_subscriptions;
create policy "read own premium" on public.premium_subscriptions
  for select using (auth.uid() = user_id);

revoke insert, update, delete on public.premium_subscriptions from anon, authenticated;

create or replace function public.is_premium(p_user uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.premium_subscriptions
    where user_id = p_user
      and status in ('active', 'trialing', 'past_due')
      and (current_period_end is null or current_period_end > now() - interval '3 days')
  );
$$;
grant execute on function public.is_premium(uuid) to authenticated;
-- Vivi2 moderation: removed videos, banned users. Admins are set with the ADMIN_EMAILS
-- environment variable; every admin action runs on the server with the service role.

alter table public.videos add column if not exists removed_at timestamptz;
alter table public.videos add column if not exists removed_reason text;

create table if not exists public.banned_users (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  reason     text,
  created_at timestamptz not null default now()
);
alter table public.banned_users enable row level security;  -- no policies: server only

create or replace function public.is_banned(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from banned_users where user_id = p_user)
$$;
grant execute on function public.is_banned(uuid) to authenticated;

-- Removed videos disappear for everyone except their owner.
create or replace function public.can_view_video(p_video uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from videos v
    where v.id = p_video
      and ((v.status = 'ready' and v.visibility in ('public','unlisted') and v.removed_at is null) or public.owns_channel(v.channel_id))
  )
$$;

drop policy if exists "videos readable" on public.videos;
create policy "videos readable" on public.videos for select
  using ((status = 'ready' and visibility in ('public','unlisted') and removed_at is null) or public.owns_channel(channel_id));

-- Banned users can't comment.
drop policy if exists "comments own insert" on public.comments;
create policy "comments own insert" on public.comments for insert
  with check (user_id = auth.uid() and public.can_view_video(video_id) and not public.is_banned(auth.uid()));

-- One open report per person per item.
create unique index if not exists reports_once_video on public.reports (reporter_id, video_id) where video_id is not null and status = 'open';
create unique index if not exists reports_once_comment on public.reports (reporter_id, comment_id) where comment_id is not null and status = 'open';
-- Vivi2 creator earnings: channel memberships, tips and members-only videos.
-- Money moves through Stripe Connect (Express accounts, destination charges).
-- Rows are written by the server only (service role).

alter type public.notification_kind add value if not exists 'tip';
alter type public.notification_kind add value if not exists 'member';

create table if not exists public.creator_accounts (
  channel_id             uuid primary key references public.channels(id) on delete cascade,
  stripe_account_id      text unique,
  charges_enabled        boolean not null default false,
  payouts_enabled        boolean not null default false,
  membership_enabled     boolean not null default false,
  membership_price_cents integer not null default 499 check (membership_price_cents between 99 and 9999),
  membership_perks       text not null default '' check (char_length(membership_perks) <= 500),
  updated_at             timestamptz not null default now()
);
alter table public.creator_accounts enable row level security;
drop policy if exists "creator accounts readable" on public.creator_accounts;
create policy "creator accounts readable" on public.creator_accounts for select using (true);
-- The Stripe account id stays private: only these columns are readable from the browser.
revoke select on public.creator_accounts from anon, authenticated;
grant select (channel_id, charges_enabled, membership_enabled, membership_price_cents, membership_perks) on public.creator_accounts to anon, authenticated;

create table if not exists public.channel_memberships (
  user_id                uuid not null references auth.users(id) on delete cascade,
  channel_id             uuid not null references public.channels(id) on delete cascade,
  stripe_subscription_id text unique,
  status                 text not null default 'active',
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  primary key (user_id, channel_id)
);
alter table public.channel_memberships enable row level security;
drop policy if exists "memberships readable" on public.channel_memberships;
create policy "memberships readable" on public.channel_memberships for select
  using (user_id = auth.uid() or public.owns_channel(channel_id));

create table if not exists public.tips (
  id                uuid primary key default gen_random_uuid(),
  channel_id        uuid not null references public.channels(id) on delete cascade,
  user_id           uuid references auth.users(id) on delete set null,
  amount_cents      integer not null check (amount_cents > 0),
  fee_cents         integer not null default 0,
  message           text check (char_length(message) <= 200),
  stripe_session_id text unique,
  created_at        timestamptz not null default now()
);
alter table public.tips enable row level security;
drop policy if exists "tips readable" on public.tips;
create policy "tips readable" on public.tips for select using (user_id = auth.uid() or public.owns_channel(channel_id));
create index if not exists tips_channel_idx on public.tips (channel_id, created_at desc);

create or replace function public.is_member(p_channel uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from channel_memberships m
    where m.channel_id = p_channel and m.user_id = auth.uid()
      and m.status in ('active', 'trialing', 'past_due')
      and (m.current_period_end is null or m.current_period_end > now() - interval '3 days')
  )
$$;
grant execute on function public.is_member(uuid) to anon, authenticated;

-- Members-only videos: only members and the owner can open them.
alter table public.videos add column if not exists members_only boolean not null default false;
grant update (members_only) on public.videos to authenticated;

create or replace function public.can_view_video(p_video uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from videos v
    where v.id = p_video
      and (
        (v.status = 'ready' and v.visibility in ('public','unlisted') and v.removed_at is null
          and (not v.members_only or public.is_member(v.channel_id)))
        or public.owns_channel(v.channel_id)
      )
  )
$$;

drop policy if exists "videos readable" on public.videos;
create policy "videos readable" on public.videos for select
  using (
    (status = 'ready' and visibility in ('public','unlisted') and removed_at is null and (not members_only or public.is_member(channel_id)))
    or public.owns_channel(channel_id)
  );

-- Locked previews of members-only videos for the channel page (no playback ids).
create or replace function public.members_only_previews(p_channel uuid)
returns table (id uuid, title text, thumbnail_url text, duration_sec integer, published_at timestamptz)
language sql stable security definer set search_path = public as $$
  select v.id, v.title, v.thumbnail_url, v.duration_sec, v.published_at
  from videos v
  where v.channel_id = p_channel and v.members_only and v.status = 'ready'
    and v.visibility = 'public' and v.removed_at is null
  order by v.published_at desc nulls last
  limit 60
$$;
grant execute on function public.members_only_previews(uuid) to anon, authenticated;

-- Who to show a members-only gate for (title + channel), without exposing playback.
create or replace function public.members_only_gate(p_video uuid)
returns table (title text, channel_id uuid, channel_handle citext, channel_name text)
language sql stable security definer set search_path = public as $$
  select v.title, c.id, c.handle, c.name
  from videos v join channels c on c.id = v.channel_id
  where v.id = p_video and v.members_only and v.status = 'ready' and v.removed_at is null and v.visibility in ('public','unlisted')
$$;
grant execute on function public.members_only_gate(uuid) to anon, authenticated;
-- Vivi2 · Live streaming (Mux live) with real-time chat.

alter type public.notification_kind add value if not exists 'live';

-- One live stream per channel. The stream key is secret: clients can't read it
-- (column grants below); the owner gets it from the server API.
create table if not exists public.live_streams (
  channel_id     uuid primary key references public.channels(id) on delete cascade,
  mux_stream_id  text unique,
  stream_key     text,
  playback_id    text,
  status         text not null default 'idle' check (status in ('idle','active','disabled')),
  title          text not null default '' check (char_length(title) <= 100),
  started_at     timestamptz,
  viewer_peak    integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists live_streams_active_idx on public.live_streams (started_at desc) where status = 'active';

alter table public.live_streams enable row level security;
drop policy if exists "live streams readable" on public.live_streams;
create policy "live streams readable" on public.live_streams for select using (true);
revoke all on public.live_streams from anon, authenticated;
grant select (channel_id, playback_id, status, title, started_at, viewer_peak, updated_at) on public.live_streams to anon, authenticated;

-- Live chat
create table if not exists public.live_messages (
  id          uuid primary key default gen_random_uuid(),
  channel_id  uuid not null references public.channels(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  body        text not null check (char_length(btrim(body)) between 1 and 300),
  created_at  timestamptz not null default now()
);
create index if not exists live_messages_channel_idx on public.live_messages (channel_id, created_at desc);

alter table public.live_messages enable row level security;
drop policy if exists "live chat readable" on public.live_messages;
create policy "live chat readable" on public.live_messages for select using (true);
drop policy if exists "live chat insert" on public.live_messages;
create policy "live chat insert" on public.live_messages for insert to authenticated
  with check (
    user_id = auth.uid()
    and not public.is_banned(auth.uid())
    and exists (select 1 from public.live_streams s where s.channel_id = live_messages.channel_id and s.status = 'active')
  );
drop policy if exists "live chat delete" on public.live_messages;
create policy "live chat delete" on public.live_messages for delete to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.channels c where c.id = live_messages.channel_id and c.owner_id = auth.uid())
  );
revoke all on public.live_messages from anon, authenticated;
grant select on public.live_messages to anon, authenticated;
grant insert (channel_id, user_id, body), delete on public.live_messages to authenticated;

-- Real-time delivery of chat messages and live status (Supabase Realtime).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.live_messages;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.live_streams;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
-- Vivi2 · Community posts, invite & earn (referrals), web push subscriptions.

alter type public.notification_kind add value if not exists 'post';
alter type public.notification_kind add value if not exists 'referral';

alter table public.notifications add column if not exists post_id uuid;

-- ── Community posts ───────────────────────────────────────────────────────────
create table if not exists public.community_posts (
  id          uuid primary key default gen_random_uuid(),
  channel_id  uuid not null references public.channels(id) on delete cascade,
  body        text not null default '' check (char_length(body) <= 2000),
  image_url   text check (image_url is null or image_url ~ '^https://'),
  like_count  integer not null default 0,
  created_at  timestamptz not null default now(),
  check (char_length(btrim(body)) > 0 or image_url is not null)
);
create index if not exists community_posts_channel_idx on public.community_posts (channel_id, created_at desc);

create table if not exists public.post_likes (
  post_id    uuid not null references public.community_posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table public.community_posts enable row level security;
alter table public.post_likes enable row level security;

drop policy if exists "posts readable" on public.community_posts;
create policy "posts readable" on public.community_posts for select using (true);
drop policy if exists "posts by channel owner" on public.community_posts;
create policy "posts by channel owner" on public.community_posts for insert to authenticated
  with check (exists (select 1 from public.channels c where c.id = channel_id and c.owner_id = auth.uid()) and not public.is_banned(auth.uid()));
drop policy if exists "posts deletable by owner" on public.community_posts;
create policy "posts deletable by owner" on public.community_posts for delete to authenticated
  using (exists (select 1 from public.channels c where c.id = channel_id and c.owner_id = auth.uid()));

drop policy if exists "post likes readable" on public.post_likes;
create policy "post likes readable" on public.post_likes for select using (true);
drop policy if exists "post likes own" on public.post_likes;
create policy "post likes own" on public.post_likes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "post likes delete own" on public.post_likes;
create policy "post likes delete own" on public.post_likes for delete to authenticated using (user_id = auth.uid());

revoke all on public.community_posts, public.post_likes from anon, authenticated;
grant select on public.community_posts, public.post_likes to anon, authenticated;
grant insert (channel_id, body, image_url), delete on public.community_posts to authenticated;
grant insert (post_id, user_id), delete on public.post_likes to authenticated;

create or replace function public.on_post_like() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.community_posts set like_count = like_count + 1 where id = new.post_id;
  else
    update public.community_posts set like_count = greatest(0, like_count - 1) where id = old.post_id;
  end if;
  return null;
end $$;
drop trigger if exists post_likes_count on public.post_likes;
create trigger post_likes_count after insert or delete on public.post_likes for each row execute function public.on_post_like();

-- Tell subscribers about a new post.
create or replace function public.on_community_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select owner_id into owner from public.channels where id = new.channel_id;
  insert into public.notifications (user_id, kind, actor_id, post_id)
    select s.subscriber_id, 'post', owner, new.id from public.subscriptions s
    where s.channel_id = new.channel_id and s.subscriber_id <> owner
    limit 5000;
  return null;
end $$;
drop trigger if exists community_posts_notify on public.community_posts;
create trigger community_posts_notify after insert on public.community_posts for each row execute function public.on_community_post();

-- ── Invite & earn ─────────────────────────────────────────────────────────────
-- A friend who joins with your link and then buys Premium earns you a free month.
create table if not exists public.referrals (
  referred_id  uuid primary key references public.profiles(id) on delete cascade,
  referrer_id  uuid not null references public.profiles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  rewarded_at  timestamptz,
  check (referred_id <> referrer_id)
);
create index if not exists referrals_referrer_idx on public.referrals (referrer_id);

create table if not exists public.premium_bonus (
  user_id  uuid primary key references public.profiles(id) on delete cascade,
  until    timestamptz not null
);

alter table public.referrals enable row level security;
alter table public.premium_bonus enable row level security;
drop policy if exists "referrals own" on public.referrals;
create policy "referrals own" on public.referrals for select to authenticated using (referrer_id = auth.uid() or referred_id = auth.uid());
drop policy if exists "bonus own" on public.premium_bonus;
create policy "bonus own" on public.premium_bonus for select to authenticated using (user_id = auth.uid());
revoke all on public.referrals, public.premium_bonus from anon, authenticated;
grant select on public.referrals, public.premium_bonus to authenticated;

-- Called by a newly signed-up user with the inviter's handle. Only works once, within 7 days of sign-up.
create or replace function public.claim_referral(p_handle text) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); inviter uuid; joined timestamptz;
begin
  if me is null then return false; end if;
  select created_at into joined from public.profiles where id = me;
  if joined is null or joined < now() - interval '7 days' then return false; end if;
  select owner_id into inviter from public.channels where handle = lower(p_handle);
  if inviter is null then select id into inviter from public.profiles where handle = lower(p_handle); end if;
  if inviter is null or inviter = me then return false; end if;
  insert into public.referrals (referred_id, referrer_id) values (me, inviter) on conflict do nothing;
  return found;
end $$;
revoke execute on function public.claim_referral(text) from public, anon;
grant execute on function public.claim_referral(text) to authenticated;

-- Server-only: reward the inviter of p_user with 30 days of Premium (once per friend).
create or replace function public.reward_referral(p_user uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare inviter uuid;
begin
  update public.referrals set rewarded_at = now()
    where referred_id = p_user and rewarded_at is null
    returning referrer_id into inviter;
  if inviter is null then return null; end if;
  insert into public.premium_bonus (user_id, until) values (inviter, now() + interval '30 days')
    on conflict (user_id) do update set until = greatest(public.premium_bonus.until, now()) + interval '30 days';
  insert into public.notifications (user_id, kind, actor_id) values (inviter, 'referral', p_user);
  return inviter;
end $$;
revoke execute on function public.reward_referral(uuid) from public, anon, authenticated;

create or replace function public.is_premium(p_user uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.premium_subscriptions
    where user_id = p_user
      and status in ('active', 'trialing', 'past_due')
      and (current_period_end is null or current_period_end > now() - interval '3 days')
  ) or exists (
    select 1 from public.premium_bonus where user_id = p_user and until > now()
  );
$$;

-- ── Web push ──────────────────────────────────────────────────────────────────
create table if not exists public.push_subscriptions (
  endpoint    text primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  p256dh      text not null,
  auth        text not null,
  lang        text not null default 'en',
  created_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
-- Vivi2 · Security cleanup suggested by the Supabase advisor.
-- Trigger functions shouldn't be callable through the API.
alter function public.touch_updated_at() set search_path = public;
revoke execute on function public.handle_new_user(), public.notify_upload(), public.on_comment_change(),
  public.on_comment_like_change(), public.on_community_post(), public.on_like_change(), public.on_post_like(),
  public.on_subscription_change(), public.on_video_published()
  from public, anon, authenticated;
