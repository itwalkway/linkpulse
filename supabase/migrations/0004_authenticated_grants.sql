-- 0004_authenticated_grants.sql
-- Idempotent least-privilege table GRANTs for the `authenticated` role
-- matching the RLS policies defined in 0002_rls_and_indexes.sql.

grant usage on schema public to authenticated;

-- Ensure anon has zero direct table access (anonymous scans are server-only via service_role)
revoke all on table
  public.profiles,
  public.channels,
  public.videos,
  public.tracked_links,
  public.video_links,
  public.scan_jobs,
  public.scan_rate_limits,
  public.alert_logs
from anon;

-- Ensure authenticated has zero access to server-only rate limit table
revoke all on table public.scan_rate_limits from authenticated;

-- Least-privilege grants for authenticated users (enforced by RLS policies)
grant select, update on table public.profiles to authenticated;

grant select, insert, update, delete on table
  public.channels,
  public.videos,
  public.tracked_links,
  public.video_links,
  public.scan_jobs
to authenticated;

grant select, insert, delete on table public.alert_logs to authenticated;
