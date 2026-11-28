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
