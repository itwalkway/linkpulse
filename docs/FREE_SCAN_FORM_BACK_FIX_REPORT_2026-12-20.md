# LinkPulse Update Report — `FreeScanForm` Back Navigation & BFCache Loading Fix

**Date:** 2026-12-20  
**Commit:** `318e2a5` (`main`)

---

## 1. Issue Summary

After running a scan on `/` and navigating to `/scan/[id]`, pressing the browser **Back** button left the `/` submit button stuck on `"Scanning 50 videos..."` (with the input and button disabled) until a hard page reload.

---

## 2. Root Cause

In `src/components/free-scan-form.tsx`, `setIsLoading(true)` remained `true` when `router.push(data.scanUrl)` navigated to `/scan/[id]`. On Back navigation, browser BFCache (`pageshow` with `persisted: true`) or Next.js client-side navigation (`popstate`) restored `/` with the stale `isLoading === true` state.

---

## 3. Changes Implemented

| File | Change |
| :--- | :--- |
| `src/lib/scan-form-state.ts` | Added pure `shouldResetScanOnPageShow(persisted, isSubmitting)` and `isAbortError(err)` helpers. |
| `src/components/free-scan-form.tsx` | Replaced plain `isLoading` with `loadingPathname === pathname`, added `isSubmittingRef` double-click guard, `AbortController` request cancellation without flashing errors on `AbortError`, and `window` `pageshow` + `popstate` listeners with unmount cleanup. |
| `src/lib/scan-form-state.test.ts` | Added unit tests covering `shouldResetScanOnPageShow` and `isAbortError`. |
| `package.json` | Wired `src/lib/scan-form-state.test.ts` into the `npm test` script. |

---

## 4. Verification

- `npm test` — **42/42** unit tests passed across 5 suites.
- `npm run lint` — Passed with 0 errors.
- `npm run build` — Passed cleanly across all 22 routes.
- Pushed to `https://github.com/itwalkway/linkpulse` (`main`, commit `318e2a5`).
