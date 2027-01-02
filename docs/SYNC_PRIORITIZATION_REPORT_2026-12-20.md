# LinkPulse Update Report — `Sync Now` Prioritization & Dashboard Summary Cards

**Date:** 2026-12-20  
**Commit:** `0679794` (`main`)

---

## 1. Summary of Changes

1. **Link Check Prioritization (`src/lib/scanner/prioritize.ts`):**
   - Added pure helper `prioritizeLinksForCheck(links, limit = 30)` that filters to `is_monitored && !is_ignored && fixed_at === null && status !== "format_typo"` and sorts:
     1. `status === "pending"` first
     2. `last_checked_at == null` next
     3. Oldest `last_checked_at` ascending
   - Returns `{ batch, totalEligible, totalPendingBeforeRun, remainingPendingAfterBatch }`.

2. **`Sync Now` Server Action (`app/dashboard/actions.ts`):**
   - Uses `prioritizeLinksForCheck(typedLinks, 30)` to select the next 30 links per run.
   - Returns clear, honest status feedback:
     - When pending links remain: `"Checked N link(s). M still queued — click Sync Now again to continue."`
     - When all monitored links are checked: `"Channel synced and all monitored links checked (N checked)."`

3. **Scheduled Cron (`app/api/cron/monitor/route.ts`):**
   - Included `status.eq.pending` in `dueLinks` and ordered by `last_checked_at` ascending (`nullsFirst: true`) while preserving its `25` default / `50` max limit.

4. **`Healthy` & `Queued / Pending` Summary Cards (`app/dashboard/channels/[id]/page.tsx`):**
   - Reused the existing `allSummary` query (zero extra DB queries) to display `Healthy` and `Queued / Pending` counts in the Overview Header (`grid-cols-2 sm:grid-cols-3 lg:grid-cols-5`).

5. **Unit Tests (`src/lib/scanner/scanner.test.ts`):**
   - Added unit tests for `prioritizeLinksForCheck` covering `pending`-first ordering, `null`/oldest `last_checked_at`, `remainingPendingAfterBatch`, and skipping unmonitored/ignored/fixed rows.

---

## 2. Verification

- `npm test` — **49/49** unit tests passed across 5 suites.
- `npm run lint` — Passed with 0 errors.
- `npm run build` — Passed cleanly across all 22 routes.
- Pushed to `https://github.com/itwalkway/linkpulse` (`main`, commit `0679794`).
