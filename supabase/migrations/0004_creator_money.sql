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
