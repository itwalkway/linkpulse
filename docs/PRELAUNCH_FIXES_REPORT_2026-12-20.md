# LinkPulse Update Report — Pre-Launch Audit Fixes (`AUD-01` to `AUD-09`)

**Date:** 2026-12-20  
**Commit:** `5a20d5c` (`main`)

---

## 1. Summary of Implemented Fixes

| ID | Summary | Files Changed |
| :--- | :--- | :--- |
| **AUD-01** | Added Privacy Policy (`/privacy`) and Terms of Service (`/terms`) Server Components; updated `SiteFooter` with `/privacy`, `/terms`, and optional `NEXT_PUBLIC_SUPPORT_EMAIL` mailto link (no `example.com` hardcoding). | `app/privacy/page.tsx`, `app/terms/page.tsx`, `src/components/site-shell.tsx`, `.env.example` |
| **AUD-02** | Added `Suspect Fail` count card to `/dashboard/channels/[id]` reusing `allSummary` (zero extra DB queries). | `app/dashboard/channels/[id]/page.tsx` |
| **AUD-03** | Extracted `sortFixQueueItems` (`confirmed_broken` / `suspect_fail` / `soft_404` → `param_dropped` / `special_rot` → `redirect_changed` → `format_typo` → `needs_manual_check`, then views/velocity descending). | `src/lib/dashboard/queue-sort.ts`, `src/components/dashboard/fix-queue.tsx` |
| **AUD-04** | Scoped `whitelistDomainAction` to mute only `needs_manual_check` and `redirect_changed` rows for that `vendor_domain` (`is_ignored = true`), keeping `is_monitored = true` so real `404`/broken checks stay active; updated button label to `Mute <domain>` with tooltip. | `app/dashboard/actions.ts`, `src/components/dashboard/fix-queue.tsx` |
| **AUD-05** | Added weekly All-Clear digest (`weekly_all_clear` deduped by ISO week in `alert_logs`) and removed `alerts@example.com` fallback (skips cleanly with `{ skipped: true, reason }` if `RESEND_API_KEY` or `EMAIL_FROM` is unset). | `app/api/cron/monitor/route.ts` |
| **AUD-06** | Added `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Strict-Transport-Security` in `headers()`. | `next.config.ts` |
| **AUD-07** | Added `{ ok, error? }` Supabase error handling across `markLinkFixedAction`, `ignoreLinkAction`, `whitelistDomainAction`, and new `restoreLinkAction`; added inline error alert and collapsible `Fixed / Ignored Links` drawer with `Restore`. | `app/dashboard/actions.ts`, `app/dashboard/channels/[id]/page.tsx`, `src/components/dashboard/fix-queue.tsx` |
| **AUD-08** | Updated `prioritizeLinksForCheck` to skip `suspect_fail` links whose `next_recheck_at > now` and return `waitingRetryCount`, surfaced in `syncChannelNowAction` status messages. | `src/lib/scanner/prioritize.ts`, `app/dashboard/actions.ts` |
| **AUD-09** | Added `ps_partner_key`, `aff_id`, `offer_id`, `invite_code`, and `gspk` to `TRACKED_AFFILIATE_PARAMS`. | `src/lib/scanner/checker.ts` |

---

## 2. Database & Environment Notes

- **New SQL Migrations:** None required.
- **New Env Var:** `NEXT_PUBLIC_SUPPORT_EMAIL` (optional; renders mailto links in `SiteFooter`, `/privacy`, and `/terms` when set).
- **External Cron Schedule (no `vercel.json` added):** Configure an external scheduler every 6–12 hours to call `GET https://<your-domain>/api/cron/monitor` with header `Authorization: Bearer <CRON_SECRET>`.

---

## 3. Verification

- `npm test` — **51/51** unit tests passed across 5 suites (including new tests in `src/lib/scanner/scanner.test.ts` for `next_recheck_at` skipping, `ps_partner_key`/`invite_code`/`gspk` param stripping, and `sortFixQueueItems`).
- `npm run lint` — Passed with 0 errors.
- `npx tsc --noEmit` — Passed with 0 errors.
- `npm run build` — Passed cleanly across all 24 routes.
- Pushed to `https://github.com/itwalkway/linkpulse` (`main`, commit `5a20d5c`).
