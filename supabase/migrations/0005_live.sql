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
