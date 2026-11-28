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
