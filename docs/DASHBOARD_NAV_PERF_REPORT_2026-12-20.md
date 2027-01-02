# LinkPulse Update Report — Dashboard Navigation & RSC Performance Fix

**Date:** 2026-12-20  
**Commit:** `365c214` (`main`)

---

## 1. Issues Investigated

1. **Missing Link to `/` in Dashboard Header:** Logged-in users on `/dashboard` had no direct header link back to the `/` Free Checker.
2. **Channel Card Click Feeling Unresponsive:** Clicking a channel card (e.g., `Santrel Media`) on `/dashboard` appeared to do nothing for several seconds.
3. **Repeated Slow `dashboard?_rsc=...` Requests:** Network DevTools showed repeated `dashboard?_rsc=...` fetches taking ~861ms–4.95s.

---

## 2. Root Causes

1. `app/dashboard/layout.tsx` lacked a `<Link href="/">Free Checker</Link>` entry (`proxy.ts` and `app/page.tsx` do not redirect authenticated users away from `/`).
2. `partialPrefetching: true` in `next.config.ts` caused Next.js `<Link>`s in `layout.tsx` and `page.tsx` to fire background `?_rsc=` prefetches on hover/viewport, each running `supabase.auth.getUser()` and DB queries.
3. `app/dashboard/channels/[id]/page.tsx` had no `loading.tsx` boundary and fetched nested `video_links(..., videos(...))` joins for **all** `tracked_links` (including unmonitored social links and healthy/ignored rows) sequentially after `channels`.

---

## 3. Changes Implemented

| File | Change |
| :--- | :--- |
| `app/dashboard/layout.tsx` | Added a separate `<Link href="/" prefetch={false}>Free Checker</Link>` in the header nav and set `prefetch={false}` on `/dashboard` and `/dashboard/settings` links. |
| `app/dashboard/page.tsx` | Set `prefetch={false}` on channel card `<Link>`s to prevent background RSC prefetch storms. |
| `app/dashboard/loading.tsx` | Added loading skeleton for `/dashboard`. |
| `app/dashboard/channels/[id]/loading.tsx` | Added loading skeleton for `/dashboard/channels/[id]` for instant click feedback. |
| `app/dashboard/channels/[id]/page.tsx` | Parallelized `channels`, lightweight `tracked_links` summary counts, and nested `video_links`/`videos` query scoped strictly to active unignored/unfixed issues (`Promise.all`). |

---

## 4. Verification

- `npm test` — **40/40** unit tests passed across 4 suites.
- `npm run lint` — Passed with 0 errors.
- `npm run build` — Passed cleanly across all 22 routes.
- Pushed to `https://github.com/itwalkway/linkpulse` (`main`, commit `365c214`).
