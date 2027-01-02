# LinkPulse Update Report — Server-Only Admin Rate-Limit Bypass

**Date:** 2026-12-20  
**Commit:** `0ccf89a` (`main`)

---

## 1. Rate-Limit & Route Audit

- **Admin UI:** No `/admin` page exists under `app/`.
- **Rate limits & cooldowns audited:**
  - `app/api/scan/free/route.ts`: `MAX_DAILY_SCANS_PER_IP = 5` (enforced via `public.scan_rate_limits`), `maxVideos: 50`, `MAX_CHECKED_LINKS_IN_FREE_SCAN = 30`.
  - `app/dashboard/actions.ts`: `SYNC_COOLDOWN_MS = 10 * 60 * 1000` (10-minute cooldown on `syncChannelNowAction`), `maxVideos: 50`, `.slice(0, 30)` link-check batching.
  - `app/api/cron/monitor/route.ts`: `limit` query param (1–50, default 25).

---

## 2. Changes Implemented

| File | Change |
| :--- | :--- |
| `src/lib/auth/admin-bypass.ts` | Added pure server-only `isAdminBypassUser(user, rawEmailsEnv)` helper. Returns `true` only when `user` is non-null, `user.email_confirmed_at` is set, and `user.email` (trimmed, lowercased) matches an entry in `ADMIN_BYPASS_EMAILS` (comma-separated, trimmed, lowercased). |
| `src/lib/auth/admin.ts` | Added `isCurrentSessionAdminBypass()`, which resolves the user strictly from the server-side Supabase session (`supabase.auth.getUser()`), never from request body, headers, or query params. |
| `app/api/scan/free/route.ts` | Skips reading and incrementing `scan_rate_limits` only when `isCurrentSessionAdminBypass()` returns `true`. Anonymous visitors and regular users keep the 5/day IP rate limit unchanged, and all SSRF, Zod, and token-hash checks remain intact. |
| `app/dashboard/actions.ts` | Skips the 10-minute `SYNC_COOLDOWN_MS` gate in `syncChannelNowAction` when `isAdminBypassUser(user)` returns `true`. |
| `.env.example` | Added empty `ADMIN_BYPASS_EMAILS=` placeholder with a short comment. |
| `src/lib/auth/admin.test.ts` & `package.json` | Added 5 unit tests covering matching email (case-insensitive & trimmed), non-matching email, unconfirmed email, empty/unset env var, and null/missing-email user. |

---

## 3. Verification

- `npm test` — **40/40** unit tests passed across 4 suites (`isAdminBypassUser`, `extractor`, `affiliate param stripping & checker heuristics`, `ssrf`).
- `npm run lint` — Passed with 0 errors.
- `npm run build` — Passed cleanly across all 22 routes.
- Pushed to `https://github.com/itwalkway/linkpulse` (`main`, commit `0ccf89a`).

---

## 4. Activation

Set `ADMIN_BYPASS_EMAILS=your-confirmed-email@example.com` in `.env.local` (for local testing) and in Vercel **Settings → Environment Variables** (for preview/production testing), then sign in with that confirmed account.
