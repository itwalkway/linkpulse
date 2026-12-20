# LinkPulse Update Report — Dashboard & Claimed Channel 404 Fix

**Date:** 2026-12-20  
**Commit:** `ba1920f` (`main`)

---

## 1. Issue Summary

After signing up and confirming email via `/auth/callback`, users were redirected to `/dashboard/channels/<channel_id>`, which returned **404 ("This page could not be found.")**, while `/dashboard` rendered **"No saved channels yet"** even though the user was authenticated and the channel had been claimed.

---

## 2. Root Cause

1. **Missing Table-Level `GRANT`s for `authenticated` Role:**  
   `0001_init.sql` and `0002_rls_and_indexes.sql` enabled Row Level Security (RLS) and created least-privilege policies, but did not include explicit `GRANT SELECT/INSERT/UPDATE/DELETE` statements for the `authenticated` role. As a result, server-side queries running under the user's authenticated session failed with Postgres `42501` (`permission denied for table channels`).
2. **Silent Error Swallowing in Dashboard Pages:**  
   - `app/dashboard/page.tsx` ignored `error` from `.from("channels")` and fell back to `[]` (`"No saved channels yet"`).
   - `app/dashboard/channels/[id]/page.tsx` ignored `error` from `.from("channels")` and called `notFound()` (404) whenever `channel` was `null`.
   - `app/auth/callback/route.ts` silently caught errors from `claimAnonymousChannel`.

---

## 3. Changes Implemented

| File | Change |
| :--- | :--- |
| `supabase/migrations/0004_authenticated_grants.sql` | Added idempotent `GRANT USAGE ON SCHEMA public TO authenticated`, least-privilege table `GRANT`s for `authenticated` matching RLS policies, and `REVOKE ALL` for `anon` (and `authenticated` on `scan_rate_limits`). |
| `app/dashboard/page.tsx` | Added `console.error` logging (`code`, `message`, `details`, `hint`) and an explicit error alert banner when `channels` query fails. |
| `app/dashboard/channels/[id]/page.tsx` | Added `console.error` logging for `channels` and `tracked_links` queries, and rendered an explicit error card on DB errors instead of calling `notFound()`. |
| `app/dashboard/settings/page.tsx` | Added `console.error` logging for `profiles` and `channels` queries. |
| `app/auth/callback/route.ts` | Added `console.error` logging when `claimAnonymousChannel` throws. |
| `LAUNCH_CHECKLIST.md` | Added `0004_authenticated_grants.sql` to the Supabase SQL Migrations checklist. |

---

## 4. Required Manual Action (Supabase SQL Editor)

Run `supabase/migrations/0004_authenticated_grants.sql` in the Supabase SQL Editor:

```sql
grant usage on schema public to authenticated;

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

revoke all on table public.scan_rate_limits from authenticated;

grant select, update on table public.profiles to authenticated;

grant select, insert, update, delete on table
  public.channels,
  public.videos,
  public.tracked_links,
  public.video_links,
  public.scan_jobs
to authenticated;

grant select, insert, delete on table public.alert_logs to authenticated;
```

---

## 5. Verification

- `npm run lint` — Passed with 0 errors.
- `npm run build` — Passed cleanly across all 22 routes.
- Pushed to `https://github.com/itwalkway/linkpulse` (`main`, commit `ba1920f`).
