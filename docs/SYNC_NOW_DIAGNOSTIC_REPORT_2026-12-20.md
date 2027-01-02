# LinkPulse Diagnostic Report — `Sync Now` Batching, `403` Behavior & Dashboard Counts

**Date:** 2026-12-20  
**Scope:** Read-only diagnostic (no code changes)

---

## 1. `Sync Now` & Cron Batch Limits

- **`Sync Now` (`app/dashboard/actions.ts`, `syncChannelNowAction`):**
  - Capped at **30 monitored links per run** (`.slice(0, 30)`).
  - Currently does **not** prioritize `status = 'pending'` or oldest `last_checked_at` first, so channels with >30 monitored links may re-check already-checked links while leaving some `pending` links queued.
- **Scheduled Cron (`app/api/cron/monitor/route.ts`):**
  - Batches due links across claimed channels with default `limit = 25` (max `50`) per run.

---

## 2. Supabase SQL Query for `@mattvidpro` (`265bfa3b-87dc-4136-a424-ae208eb46ae1`)

Run in Supabase SQL Editor to inspect status breakdown:

```sql
select
  status,
  is_monitored,
  is_ignored,
  count(*) as link_count
from public.tracked_links
where channel_id = '265bfa3b-87dc-4136-a424-ae208eb46ae1'
group by status, is_monitored, is_ignored
order by link_count desc;
```

---

## 3. Why `bluehost.com/all-access` Can Pass Free Scan and Return `403` on `Sync Now`

- Both Free Scan and `Sync Now` run `checkSingleLink` in `src/lib/scanner/checker.ts` (`HEAD` → `GET` fallback + `GET` Soft-404 inspection on `text/html`).
- Bluehost sits behind WAF/CDN bot protection on shared Vercel datacenter IPs; back-to-back `HEAD` + `GET` requests or a repeat check during `Sync Now` can trigger WAF `403` bot-scoring, which `checker.ts` safely classifies as `needs_manual_check` (`HTTP 403 (anti-bot or rate limit)`).

---

## 4. Adding `Healthy` & `Queued / Pending` Cards to `/dashboard/channels/[id]`

- `allSummary` in `app/dashboard/channels/[id]/page.tsx` already fetches `id, status, is_monitored, is_ignored, fixed_at` for all `tracked_links` in the channel.
- Adding `Healthy` and `Queued / Pending` summary cards requires **zero** additional database queries.
