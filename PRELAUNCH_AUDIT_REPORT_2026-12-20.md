# LinkPulse Pre-Launch Audit Report

**Date:** 2026-12-20  
**Scope:** Full read-only code, security, UX, SEO, cron, and build audit of `LinkPulse`  
**Code / DB / Git Modifications:** None (strictly read-only)

---

## Executive Summary — Launch Verdict: **CONDITIONAL NO-GO (for Public Paid/Indexed Launch) / GO (for Private Beta Preview)**

The core zero-OAuth YouTube scanning engine, SSRF protections, Supabase RLS + `authenticated` table grants, `ADMIN_BYPASS_EMAILS` gate, and `npm test` / `npm run lint` / `npx tsc --noEmit` / `npm run build` are all in solid shape.

However, before opening to **public indexed traffic or paid users**, there are **1 P0 Blocker** (missing legal/privacy/terms pages required for SaaS & YouTube API compliance) and several **P1 Fix Before Launch** items (dashboard `Suspect Fail` card math gap, dashboard queue severity sorting, missing security headers, unimplemented weekly All-Clear digest, and `Whitelist <domain>` suppressing real `404`s).

---

## Prioritized Findings Table

| ID | Severity | Area | Finding | File:Line | Recommended Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **AUD-01** | **P0 Blocker** | Legal / Marketing | No Privacy Policy (`/privacy`), Terms of Service (`/terms`), or Contact/Support link exists anywhere in `app/` or `SiteFooter`. | `src/components/site-shell.tsx:41-75` | Add `/privacy`, `/terms`, and a support email/contact link in `SiteFooter` before public launch. |
| **AUD-02** | **P1 Fix Before Launch** | Dashboard Math | `Suspect Fail (Retrying)` links are in `ACTIVE_ISSUE_STATUSES` (shown in queue) but excluded from the `Confirmed Broken` card (`105 + 18 + 22 = 145 != 147`). | `app/dashboard/channels/[id]/page.tsx:164-202` | Add a `Suspect Fail` / `Retrying` count card or include a clear sub-label on `Confirmed Broken` so all `monitoredCount` links reconcile visually. |
| **AUD-03** | **P1 Fix Before Launch** | Dashboard UX | `PriorityFixQueue` sorts only by `combinedViews` or `combinedVelocity30d`—unlike `/scan/[id]` (`SEVERITY_RANK`), `Needs Manual Check` / `Redirect Changed` can rank above `Confirmed Broken`. | `src/components/dashboard/fix-queue.tsx:102-107` | Sort by severity rank (`confirmed_broken`/`suspect_fail`/`soft_404` → `param_dropped`/`special_rot` → `redirect_changed` → `format_typo` → `needs_manual_check`) before views/velocity. |
| **AUD-04** | **P1 Fix Before Launch** | Scanner / Actions | `whitelistDomainAction` sets `is_monitored = false, is_ignored = true` across the entire `vendor_domain`, suppressing real future `404` / DNS failures on that domain. | `app/dashboard/actions.ts:70-87` | Add a domain-level mute/suppress mode for `needs_manual_check` / `redirect_changed` only, or warn clearly that whitelisting disables all monitoring for that domain. |
| **AUD-05** | **P1 Fix Before Launch** | Cron / Email | Weekly All-Clear digest (`profiles.weekly_digest_enabled`) is configurable in Settings UI but not implemented in `/api/cron/monitor`. | `app/api/cron/monitor/route.ts:148-200`, `src/components/dashboard/settings-form.tsx:62-70` | Implement weekly All-Clear digest dispatch in `/api/cron/monitor` (deduped by ISO week in `alert_logs`). |
| **AUD-06** | **P1 Fix Before Launch** | Security Headers | `next.config.ts` does not configure `X-Frame-Options`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, or `Strict-Transport-Security`. | `next.config.ts:1-17` | Add standard security headers in `next.config.ts` `headers()`. |
| **AUD-07** | **P1 Fix Before Launch** | Dashboard Actions | `markLinkFixedAction`, `ignoreLinkAction`, and `whitelistDomainAction` do not check/return Supabase `{ error }`, and there is no Undo / Un-ignore / View Ignored UI. | `app/dashboard/actions.ts:28-87` | Check `{ error }` and return `{ ok, error }` to `fix-queue.tsx`; add a collapsible "Ignored / Fixed Links" drawer with Restore action. |
| **AUD-08** | **P1 Fix Before Launch** | Retry Timing | `syncChannelNowAction` re-checks `suspect_fail` without checking `next_recheck_at`, allowing rapid manual clicks to promote `suspect_fail` → `confirmed_broken` before 6–12h; no `vercel.json` cron is active yet. | `app/dashboard/actions.ts:277-285`, `src/lib/scanner/prioritize.ts:22-30` | Skip `suspect_fail` rows whose `next_recheck_at > now` during manual `Sync Now` (or require cron/6–12h elapsed), and enable scheduled cron per `LAUNCH_CHECKLIST.md`. |
| **AUD-09** | **P2 Post-Launch** | Scanner / Params | `TRACKED_AFFILIATE_PARAMS` only checks `ref, via, aff, fp_ref, fpr, tag, utm_source` for `param_dropped`; stripping `ps_partner_key`, `aff_id`, or `invite_code` while keeping `utm_source`+`utm_campaign` would pass as `healthy`. | `src/lib/scanner/checker.ts:56-64`, `1104-1128` | Add `ps_partner_key`, `aff_id`, `offer_id`, `invite_code`, `gspk` to `TRACKED_AFFILIATE_PARAMS`. |
| **AUD-10** | **P2 Post-Launch** | SSRF | `validateUrlForFetch` resolves DNS separately from `fetchImpl` / `https.request` (theoretical DNS rebinding TOCTOU window). | `src/lib/scanner/ssrf.ts:163-204`, `src/lib/scanner/checker.ts:650-665` | Pin the validated IP address on the outbound socket/agent in a future hardening pass. |
| **AUD-11** | **P2 Post-Launch** | Extractor TLDs | `BARE_NO_PATH_TLDS` includes `.me` and `.dev`, so prose like `read.me` without a path would still extract; `.app`, `.xyz`, `.shop` require scheme/`www.`/path. | `src/lib/scanner/extractor.ts:100-125` | Monitor real-world scans and refine `BARE_NO_PATH_TLDS` if `.me`/`.dev` prose appears. |
| **AUD-12** | **P2 Post-Launch** | Dashboard Copy | `/scan/[id]` labels the Studio button `"Edit in YouTube Studio"` while `/dashboard/channels/[id]` labels it `"Open in YouTube Studio"`. | `src/components/scan-video-list.tsx:55`, `src/components/dashboard/fix-queue.tsx:329` | Standardize button copy across both views. |
| **AUD-13** | **P2 Post-Launch** | Email / Cron | Alert emails lack a `List-Unsubscribe` header / signed unsubscribe link, and `cron/monitor` has no cursor for scaling beyond ~50 channels/run. | `app/api/cron/monitor/route.ts:60-86`, `189-195` | Add `List-Unsubscribe` header and cursor/per-channel pagination when user count grows. |
| **AUD-14** | **P2 Post-Launch** | Error Boundaries | No custom `app/not-found.tsx`, `app/error.tsx`, or `app/global-error.tsx` exists. | `app/` | Add branded error & 404 boundaries. |
| **AUD-15** | **P2 Post-Launch** | Rate Limit | `scan_rate_limits` read-then-upsert is non-atomic under concurrent bursts, and `rateUpsertErr` is logged without blocking. | `app/api/scan/free/route.ts:96-148` | Move increment into an atomic SQL RPC (`insert ... on conflict do update set count = count + 1`). |

---

## Detailed Section-by-Section Findings

### 1. Core Scanner, Classifier & Extraction Accuracy
- **`@jonocatliff` 149 vs 147 Monitored Links:** Both `/scan/[id]` (`app/scan/[id]/page.tsx`) and `/dashboard/channels/[id]` (`app/dashboard/channels/[id]/page.tsx:164`) count `is_monitored === true`. A drop from `149` to `147` occurs either when 2 links were whitelisted (`whitelistDomainAction` sets `is_monitored = false`) or when comparing an older Free Scan against a newer scan after `BARE_NO_PATH_TLDS` / `extractor.ts` tightening.
- **Retry & Soft-404:** `detectSoft404` (`src/lib/scanner/checker.ts:453-476`) strips `<script>`, `<style>`, `<noscript>`, `<template>`, `<svg>`, and comments before matching, protecting against hydration-payload false positives. `detectParamStripping` (`checker.ts:1104`) runs before `detectRedirectChange`.
- **SSRF:** `src/lib/scanner/ssrf.ts` enforces `http:`/`https:`, blocks `localhost`/`.local`/`.internal`, IPv4/IPv6 private/loopback/link-local/CGNAT/multicast ranges, and `checker.ts` re-validates every hop (`redirect: "manual"`, max 7 hops, 12s timeout, 30KB HTML cap).

### 2. Dashboard, Queue UX & Interactive Actions
- Summary card counts in `app/dashboard/channels/[id]/page.tsx:164-202` now include `Monitored Links`, `Healthy`, `Queued / Pending`, `Confirmed Broken`, `Redirect / Param`, `Special Rot`, `Formatting Typos`, `Manual Check`, and `Fixed / Saved` (missing `Suspect Fail` count in the cards).
- `Sync Now` uses `prioritizeLinksForCheck` (`src/lib/scanner/prioritize.ts`), prioritizing `pending` → `last_checked_at == null` → oldest `last_checked_at`, capped at 30 links/run.
- `FreeScanForm` (`src/components/free-scan-form.tsx`) uses `window.location.assign` + `pagehide`/`pageshow`/`popstate`/`visibilitychange` + `useEffect` reset to prevent stuck Back-button loading states.

### 3. Cron, Background Monitoring & Email Alerts
- `app/api/cron/monitor/route.ts` enforces `Authorization: Bearer ${CRON_SECRET}` using `timingSafeEqual` (`401` on missing/wrong secret), deduplicates `broken_links` emails via `alert_logs.dedup_key`, and safely skips sending if `RESEND_API_KEY` is omitted.
- No `vercel.json` is present (intentional for Vercel Hobby plan).

### 4. Auth, Security, Rate Limiting & Supabase RLS
- **RLS & Grants:** Enabled on all 8 tables (`0002_rls_and_indexes.sql`), least-privilege `authenticated` grants in `0004_authenticated_grants.sql`, zero `anon` table access, `scan_rate_limits` locked to `service_role` only.
- **Admin Client & Bypass:** `SUPABASE_SERVICE_ROLE_KEY` (`src/lib/supabase/admin.ts`) and `ADMIN_BYPASS_EMAILS` (`src/lib/auth/admin.ts`, `src/lib/auth/admin-bypass.ts`) are strictly server-only (`typeof window !== "undefined"` guards). `isAdminBypassUser` requires a server-verified `supabase.auth.getUser()` session with `email_confirmed_at` set.

### 5. Custom Domain, SEO, Marketing Pages & Legal Readiness
- Public SEO routes (`/`, `/tools/youtube-broken-link-checker`, `/vs/geniuslink`, `/vs/tubebuddy`) are Server Components with unique `<title>`, `meta description`, `canonical`, and JSON-LD.
- `proxy.ts` enforces `X-Robots-Tag: noindex, nofollow` on `*.vercel.app`, `localhost`, when `NEXT_PUBLIC_ALLOW_INDEXING !== "true"`, and on `/dashboard/*`, `/auth/*`, `/settings/*`, `/scan/*`, `/api/*`.
- `app/api/cron/monitor/route.ts:152` has fallback `"LinkPulse <alerts@example.com>"` when `EMAIL_FROM` is unset.

### 6. Billing / Tier Gating
- **Not implemented yet** (deferred to `LAUNCH_CHECKLIST.md` Phase 2). Pricing on `/` (`app/page.tsx:167-247`) is clearly labeled **Beta / Early Access** (`Billing opens post-beta`).

### 7. Build, Dependencies & Tests
- **Executed Commands (all passed on 2026-12-20):**
  - `npm test`: **49/49** unit tests passed across 5 suites (`isAdminBypassUser`, `scan-form-state`, `extractor`, `affiliate param stripping & checker heuristics`, `ssrf`).
  - `npm run lint`: Passed (0 errors/warnings).
  - `npx tsc --noEmit`: Passed (0 errors).
  - `npm run build`: Passed cleanly across all 22 routes (`next@16.5.3`, `react@19.3.1`).
- **Missing Test Coverage:** `claimAnonymousChannel`, RLS isolation integration tests, `syncChannelNowAction` / `whitelistDomainAction`, cron `suspect_fail` → `confirmed_broken` promotion, Resend alert dedup, and `/api/scan/free` rate-limit enforcement.

---

## Required Production Environment Variables

- `NEXT_PUBLIC_APP_URL` (set to custom domain `https://...` when live)
- `NEXT_PUBLIC_ALLOW_INDEXING` (`"false"` on preview/`.vercel.app`, `"true"` on production custom domain)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` *(server-only)*
- `YOUTUBE_API_KEY` *(server-only)*
- `CRON_SECRET` *(server-only)*
- `RESEND_API_KEY` *(server-only; optional in preview, required for live email alerts)*
- `EMAIL_FROM` *(server-only; verified Resend sender domain for live alerts)*
- `ADMIN_BYPASS_EMAILS` *(server-only; optional comma-separated confirmed admin emails)*

---

## Ready-to-Run Supabase SQL Verification Queries

### 1. Verify RLS Enabled on All Public Tables
```sql
select
  schemaname,
  tablename,
  rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
```

### 2. Inspect `@jonocatliff` (or Any Channel) Status & Monitored Breakdown
```sql
select
  status,
  is_monitored,
  is_ignored,
  (fixed_at is not null) as is_fixed,
  count(*) as link_count
from public.tracked_links
where channel_id = '<CHANNEL_UUID>'
group by status, is_monitored, is_ignored, (fixed_at is not null)
order by link_count desc;
```

### 3. Check Orphaned Anonymous Trial Channels & `scan_rate_limits` Health
```sql
select
  count(*) filter (where is_anonymous_trial = true and owner_id is null) as unclaimed_trial_channels,
  count(*) filter (where is_anonymous_trial = false and owner_id is not null) as claimed_channels
from public.channels;

select
  window_date,
  count(*) as unique_ips,
  sum(count) as total_scans
from public.scan_rate_limits
group by window_date
order by window_date desc
limit 14;
```
