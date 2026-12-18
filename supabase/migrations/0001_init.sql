-- 0001_init.sql
-- Idempotent initial schema for LinkPulse (Zero-OAuth YouTube Link Safety Radar)

create extension if not exists pgcrypto;

-- 1. profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  plan text not null default 'free',
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do update
    set email = coalesce(excluded.email, public.profiles.email);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. channels
create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  youtube_channel_id text not null,
  handle text,
  title text,
  thumbnail_url text,
  is_anonymous_trial boolean not null default true,
  claim_token_hash text,
  last_synced_at timestamptz,
  created_at timestamptz not null default now()
);

-- 3. videos
create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  youtube_video_id text not null,
  title text,
  description text,
  published_at timestamptz,
  view_count bigint not null default 0,
  previous_view_count bigint,
  view_snapshot_at timestamptz,
  view_velocity_30d bigint not null default 0,
  last_synced_at timestamptz,
  unique (channel_id, youtube_video_id)
);

-- 4. tracked_links
create table if not exists public.tracked_links (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  normalized_url text not null,
  vendor_domain text not null,
  link_category text not null check (
    link_category in (
      'affiliate_tool',
      'discord',
      'drive_notion',
      'googl',
      'resource',
      'social',
      'other'
    )
  ),
  is_monitored boolean not null default true,
  is_ignored boolean not null default false,
  status text not null default 'pending' check (
    status in (
      'pending',
      'healthy',
      'suspect_fail',
      'confirmed_broken',
      'needs_manual_check',
      'redirect_changed',
      'param_dropped',
      'soft_404',
      'special_rot',
      'format_typo'
    )
  ),
  http_status int,
  final_url text,
  redirect_chain jsonb not null default '[]'::jsonb,
  original_params jsonb not null default '[]'::jsonb,
  dropped_params jsonb not null default '[]'::jsonb,
  fail_streak int not null default 0,
  status_reason text,
  last_checked_at timestamptz,
  next_recheck_at timestamptz,
  fixed_at timestamptz,
  unique (channel_id, normalized_url)
);

-- 5. video_links
create table if not exists public.video_links (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos(id) on delete cascade,
  link_id uuid not null references public.tracked_links(id) on delete cascade,
  raw_url text not null,
  line_number int not null,
  line_snippet text not null default '',
  unique (video_id, link_id, line_number)
);

-- 6. scan_jobs
create table if not exists public.scan_jobs (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  status text not null default 'queued' check (
    status in ('queued', 'running', 'completed', 'failed')
  ),
  videos_scanned int not null default 0,
  links_found int not null default 0,
  issues_found int not null default 0,
  error_message text,
  access_token_hash text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- 7. scan_rate_limits (server-only via service role)
create table if not exists public.scan_rate_limits (
  ip_hash text not null,
  window_date date not null,
  count int not null default 1,
  primary key (ip_hash, window_date)
);

-- 8. alert_logs
create table if not exists public.alert_logs (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  alert_type text not null,
  dedup_key text not null unique,
  sent_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb
);
