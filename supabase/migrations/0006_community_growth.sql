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
