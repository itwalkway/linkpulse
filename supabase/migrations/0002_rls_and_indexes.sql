-- 0002_rls_and_indexes.sql
-- Idempotent Row Level Security policies, performance indexes, and issue grouping helper

-- ============================================================================
-- 1. Enable Row Level Security (RLS) on EVERY table
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.channels enable row level security;
alter table public.videos enable row level security;
alter table public.tracked_links enable row level security;
alter table public.video_links enable row level security;
alter table public.scan_jobs enable row level security;
alter table public.scan_rate_limits enable row level security;
alter table public.alert_logs enable row level security;

-- Note on anonymous/public scans:
-- There are intentionally NO `anon` SELECT policies on channels, videos,
-- tracked_links, video_links, scan_jobs, scan_rate_limits, or alert_logs.
-- Anonymous free-scan reads happen strictly on the server using
-- SUPABASE_SERVICE_ROLE_KEY after verifying a signed/unguessable token
-- (e.g. scan_jobs.access_token_hash or channels.claim_token_hash).

-- ============================================================================
-- 2. Least-privilege RLS policies for authenticated users
-- ============================================================================

-- profiles: users can read and update only their own profile
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- channels: users can CRUD only channels where owner_id = auth.uid()
drop policy if exists "channels_select_own" on public.channels;
create policy "channels_select_own"
  on public.channels
  for select
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "channels_insert_own" on public.channels;
create policy "channels_insert_own"
  on public.channels
  for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "channels_update_own" on public.channels;
create policy "channels_update_own"
  on public.channels
  for update
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "channels_delete_own" on public.channels;
create policy "channels_delete_own"
  on public.channels
  for delete
  to authenticated
  using (owner_id = auth.uid());

-- videos: scoped via parent channel ownership
drop policy if exists "videos_select_own" on public.videos;
create policy "videos_select_own"
  on public.videos
  for select
  to authenticated
  using (
    exists (
      select 1 from public.channels c
      where c.id = videos.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "videos_insert_own" on public.videos;
create policy "videos_insert_own"
  on public.videos
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.channels c
      where c.id = videos.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "videos_update_own" on public.videos;
create policy "videos_update_own"
  on public.videos
  for update
  to authenticated
  using (
    exists (
      select 1 from public.channels c
      where c.id = videos.channel_id
        and c.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.channels c
      where c.id = videos.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "videos_delete_own" on public.videos;
create policy "videos_delete_own"
  on public.videos
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.channels c
      where c.id = videos.channel_id
        and c.owner_id = auth.uid()
    )
  );

-- tracked_links: scoped via parent channel ownership
drop policy if exists "tracked_links_select_own" on public.tracked_links;
create policy "tracked_links_select_own"
  on public.tracked_links
  for select
  to authenticated
  using (
    exists (
      select 1 from public.channels c
      where c.id = tracked_links.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "tracked_links_insert_own" on public.tracked_links;
create policy "tracked_links_insert_own"
  on public.tracked_links
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.channels c
      where c.id = tracked_links.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "tracked_links_update_own" on public.tracked_links;
create policy "tracked_links_update_own"
  on public.tracked_links
  for update
  to authenticated
  using (
    exists (
      select 1 from public.channels c
      where c.id = tracked_links.channel_id
        and c.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.channels c
      where c.id = tracked_links.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "tracked_links_delete_own" on public.tracked_links;
create policy "tracked_links_delete_own"
  on public.tracked_links
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.channels c
      where c.id = tracked_links.channel_id
        and c.owner_id = auth.uid()
    )
  );

-- video_links: scoped via parent video -> channel ownership
drop policy if exists "video_links_select_own" on public.video_links;
create policy "video_links_select_own"
  on public.video_links
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.videos v
      join public.channels c on c.id = v.channel_id
      where v.id = video_links.video_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "video_links_insert_own" on public.video_links;
create policy "video_links_insert_own"
  on public.video_links
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.videos v
      join public.channels c on c.id = v.channel_id
      where v.id = video_links.video_id
        and c.owner_id = auth.uid()
    )
    and exists (
      select 1
      from public.tracked_links tl
      join public.channels c on c.id = tl.channel_id
      where tl.id = video_links.link_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "video_links_update_own" on public.video_links;
create policy "video_links_update_own"
  on public.video_links
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.videos v
      join public.channels c on c.id = v.channel_id
      where v.id = video_links.video_id
        and c.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.videos v
      join public.channels c on c.id = v.channel_id
      where v.id = video_links.video_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "video_links_delete_own" on public.video_links;
create policy "video_links_delete_own"
  on public.video_links
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.videos v
      join public.channels c on c.id = v.channel_id
      where v.id = video_links.video_id
        and c.owner_id = auth.uid()
    )
  );

-- scan_jobs: scoped via parent channel ownership
drop policy if exists "scan_jobs_select_own" on public.scan_jobs;
create policy "scan_jobs_select_own"
  on public.scan_jobs
  for select
  to authenticated
  using (
    exists (
      select 1 from public.channels c
      where c.id = scan_jobs.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "scan_jobs_insert_own" on public.scan_jobs;
create policy "scan_jobs_insert_own"
  on public.scan_jobs
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.channels c
      where c.id = scan_jobs.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "scan_jobs_update_own" on public.scan_jobs;
create policy "scan_jobs_update_own"
  on public.scan_jobs
  for update
  to authenticated
  using (
    exists (
      select 1 from public.channels c
      where c.id = scan_jobs.channel_id
        and c.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.channels c
      where c.id = scan_jobs.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "scan_jobs_delete_own" on public.scan_jobs;
create policy "scan_jobs_delete_own"
  on public.scan_jobs
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.channels c
      where c.id = scan_jobs.channel_id
        and c.owner_id = auth.uid()
    )
  );

-- alert_logs: scoped via parent channel ownership
drop policy if exists "alert_logs_select_own" on public.alert_logs;
create policy "alert_logs_select_own"
  on public.alert_logs
  for select
  to authenticated
  using (
    exists (
      select 1 from public.channels c
      where c.id = alert_logs.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "alert_logs_insert_own" on public.alert_logs;
create policy "alert_logs_insert_own"
  on public.alert_logs
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.channels c
      where c.id = alert_logs.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "alert_logs_delete_own" on public.alert_logs;
create policy "alert_logs_delete_own"
  on public.alert_logs
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.channels c
      where c.id = alert_logs.channel_id
        and c.owner_id = auth.uid()
    )
  );

-- scan_rate_limits: no client policies (service_role only)

-- ============================================================================
-- 3. Indexes
-- ============================================================================
create index if not exists idx_channels_owner_id
  on public.channels (owner_id);

create index if not exists idx_videos_channel_velocity
  on public.videos (channel_id, view_velocity_30d desc);

create index if not exists idx_tracked_links_channel_status_recheck
  on public.tracked_links (channel_id, status, next_recheck_at);

create index if not exists idx_video_links_link_id
  on public.video_links (link_id);

-- ============================================================================
-- 4. Secure RPC helper: Group issues by tracked_link / vendor_domain
-- ============================================================================
-- SECURITY INVOKER ensures caller RLS policies apply automatically:
--   * Authenticated users only see rows for channels they own (owner_id = auth.uid()).
--   * Anonymous callers get zero rows (no anon policy exists).
--   * Server routes using SUPABASE_SERVICE_ROLE_KEY (after verifying signed scan tokens)
--     can call this RPC to render the Priority Fix Queue for anonymous scans.
create or replace function public.get_channel_issue_groups(p_channel_id uuid)
returns table (
  link_id uuid,
  vendor_domain text,
  normalized_url text,
  link_category text,
  status text,
  http_status int,
  final_url text,
  dropped_params jsonb,
  status_reason text,
  affected_video_count bigint,
  combined_views bigint,
  combined_velocity_30d bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    tl.id as link_id,
    tl.vendor_domain,
    tl.normalized_url,
    tl.link_category,
    tl.status,
    tl.http_status,
    tl.final_url,
    tl.dropped_params,
    tl.status_reason,
    count(distinct v.id) as affected_video_count,
    coalesce(sum(v.view_count), 0)::bigint as combined_views,
    coalesce(sum(v.view_velocity_30d), 0)::bigint as combined_velocity_30d
  from public.tracked_links tl
  join public.video_links vl on vl.link_id = tl.id
  join public.videos v on v.id = vl.video_id
  where tl.channel_id = p_channel_id
    and tl.is_monitored = true
    and tl.is_ignored = false
    and tl.fixed_at is null
    and tl.status in (
      'confirmed_broken',
      'param_dropped',
      'soft_404',
      'special_rot',
      'redirect_changed',
      'needs_manual_check',
      'format_typo'
    )
  group by
    tl.id,
    tl.vendor_domain,
    tl.normalized_url,
    tl.link_category,
    tl.status,
    tl.http_status,
    tl.final_url,
    tl.dropped_params,
    tl.status_reason
  order by
    combined_velocity_30d desc,
    combined_views desc,
    affected_video_count desc;
$$;

revoke all on function public.get_channel_issue_groups(uuid) from public;
grant execute on function public.get_channel_issue_groups(uuid) to authenticated, service_role;
