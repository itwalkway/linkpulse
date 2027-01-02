# LinkPulse Update Report — `FreeScanForm` React `<Activity>` / BFCache Stuck Loading Fix

**Date:** 2026-12-20  
**Commit:** `15ad221` (`main`)

---

## 1. Issue Summary

Even after commit `318e2a5`, scanning a channel from `/` and pressing the browser **Back** button from `/scan/[id]` still left the submit button stuck on `"Scanning 50 videos..."` in production until a manual reload.

---

## 2. Exact Root Cause

- **Stack:** `next@16.5.3`, `react@19.3.1`, `react-dom@19.3.1` with `cacheComponents: true` and `partialPrefetching: true` in `next.config.ts`.
- **Root cause in `318e2a5` (`src/components/free-scan-form.tsx`):**
  1. On scan success, `loadingPathname` remained `"/"` while `router.push(data.scanUrl)` navigated to `/scan/[id]`, and `isSubmittingRef.current` was set to `false` prior to navigation.
  2. In Next.js 16 + React 19.3 (`<Activity>` / Router Cache), hiding `/` ran `useEffect` cleanup without clearing `loadingPathname`, and `shouldResetScanOnPageShow(false, false)` returned `false`. Returning to `/` via Back restored the preserved state where `loadingPathname === pathname` (`"/" === "/"`) evaluated back to `true`.

---

## 3. Changes Implemented

| File | Change |
| :--- | :--- |
| `src/lib/scan-form-state.ts` | Updated `shouldResetScanOnPageShow(persisted, hasActiveFetch)` to return `persisted || !hasActiveFetch`, and added `shouldResetOnVisibilityChange(visibilityState, hasActiveFetch)`. |
| `src/components/free-scan-form.tsx` | Replaced `loadingPathname` with `isLoading` + `abortControllerRef` active-fetch tracking. Added `resetScanState()` on `useEffect` cleanup, `useEffect` re-activation timer (when no fetch is active), `pagehide`, `pageshow`, `popstate`, and `visibilitychange`. Switched successful redirect to `window.location.assign(data.scanUrl)` after resetting state. |
| `src/lib/scan-form-state.test.ts` | Updated and added unit tests covering `shouldResetScanOnPageShow`, `shouldResetOnVisibilityChange`, and `isAbortError`. |

---

## 4. Verification

- `npm test` — **43/43** unit tests passed across 5 suites.
- `npm run lint` — Passed with 0 errors.
- `npm run build` — Passed cleanly across all 22 routes.
- Pushed to `https://github.com/itwalkway/linkpulse` (`main`, commit `15ad221`).
