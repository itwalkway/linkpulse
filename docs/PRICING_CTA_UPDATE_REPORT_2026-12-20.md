# Pricing Card CTA & Signup Plan Intent Report

**Date:** 2026-12-20  
**Commit:** `258fc78` (`main` -> `origin/main`)  
**Status:** Completed, verified, and pushed

## Summary

Added working CTA buttons to the three Beta / Early Access pricing cards on `/` (`app/page.tsx`) and wired `plan` query-parameter handling on `/auth/signup` (`app/auth/signup/page.tsx`), without adding any billing or Stripe code and while keeping `/` as a static SSG Server Component (`○ (Static)`).

## Changes Made

1. **Homepage Pricing Cards & Scanner Anchor — `app/page.tsx`**
   - Added `id="free-scanner"` and `scroll-mt-24` on the `FreeScanForm` wrapper so the Free Scan CTA scrolls smoothly to the scanner input.
   - Updated the 3 Beta / Early Access pricing cards to `flex flex-col justify-between` and added dedicated CTAs while preserving the `"Billing opens post-beta. Free scan is live now."` disclaimer:
     - **Free Scan ($0):** `"Run Free Scan"` linking to `#free-scanner`.
     - **Creator (Beta) (~$19/mo):** `"Start Free Beta"` linking to `/auth/signup?plan=creator` (`prefetch={false}`), with `"No credit card required during beta"` underneath.
     - **Pro (Beta) (~$39/mo):** `"Request Early Access"` linking to `/auth/signup?plan=pro` (`prefetch={false}`), with `"No credit card required during beta"` underneath.

2. **Signup Plan Intent & Logged-In Redirect — `app/auth/signup/page.tsx`**
   - Read `plan = searchParams.get("plan")` (`creator` / `pro`) to show plan-specific beta subtitle copy confirming no credit card is required during beta.
   - Added an authenticated session check (`supabase.auth.getUser()`) when `!claimId` so already signed-in users are redirected directly to `/dashboard`.

## Verification

- `npm test`: **51/51** passed (`5` suites, `0` failed)
- `npm run lint`: passed (`eslint`, exit code `0`)
- `npx tsc --noEmit`: passed (exit code `0`)
- `npm run build`: passed (`next build`, exit code `0`; `/` built as `○ (Static)`)
