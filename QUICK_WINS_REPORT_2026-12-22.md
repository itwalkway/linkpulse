# LinkPulse Pre-VPS Quick Wins Report

**Date:** 2026-12-22  
**Status:** Implemented, verified (`59/59` tests, `lint`, `tsc --noEmit`, `next build` passed), and pushed to `main`

---

## 1. Files Changed per Quick Win

### Spec & Tests
- `QUICK_WINS_SPEC_2026-12-22.md` — pre-implementation design spec & quota breakdown
- `src/lib/quick-wins.test.ts` — unit tests for `selectRepresentativeVideos`, CSV escaping/formula-injection neutralization, share token generation/hashing, and `computeRevenueRiskEstimate`
- `package.json` — added `src/lib/quick-wins.test.ts` to `npm test`

### Quick Win 1: Smarter Free Scan Video Sampling
- `src/lib/scanner/youtube.ts` — added `selectRepresentativeVideos()` (deduped 15 newest + 20 top-viewed older + 15 oldest = 50 videos, with viewCount fallback slot-filling) and `samplingMode: "representative"` + `fetchWindow` in `syncYouTubeChannel()`
- `app/api/scan/free/route.ts` — switched Free Scan to `{ maxVideos: 50, samplingMode: "representative", fetchWindow: 250 }`
- `src/components/free-scan-form.tsx` — updated default CTA button label to `"Scan 50-Video Mix Free"`
- `app/tools/youtube-broken-link-checker/page.tsx` — updated metadata and hero copy to describe the 50-video representative mix

### Quick Win 2: Zero-OAuth Fixing & Delegation Tools
- **2A. Safe CSV Export**
  - `src/lib/export/csv.ts` — RFC 4180 CSV builder with formula-injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r` prefixed with `'`)
  - `app/api/channels/[id]/export/route.ts` — authenticated + owner-scoped `GET` export endpoint (`Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="linkpulse-<safe-slug>.csv"`, `Cache-Control: no-store`)
  - `app/dashboard/channels/[id]/page.tsx` — added `Export CSV` button in channel header
- **2B. One-Click "Find / Replace" Copy Helper**
  - `src/components/dashboard/fix-queue.tsx` — added optional `"New URL (optional)"` input + `"Copy Find/Replace"` button with `"Copied!"` feedback and clipboard error handling inside expanded issue cards
- **2C. Read-Only Shareable Report Link (`/share/[token]`)**
  - `supabase/migrations/0005_channel_share_links.sql` — new `public.channel_share_links` table with RLS policies & least-privilege `authenticated` grants (zero `anon` access)
  - `src/lib/security/tokens.ts` — added `generateShareToken()` (`24` random bytes `base64url`)
  - `app/dashboard/actions.ts` — added `createOrRotateShareLinkAction` and `revokeShareLinkAction`
  - `src/components/dashboard/share-button.tsx` — UI control to generate/rotate, copy, and revoke share links
  - `app/dashboard/channels/[id]/page.tsx` — wired `ShareReportButton` and active share link lookup
  - `app/share/[token]/page.tsx` — read-only non-sensitive report page (`robots: noindex, nofollow`)
  - `proxy.ts` — added `/share` to `NOINDEX_PREFIXES` (`X-Robots-Tag: noindex, nofollow`)

### Quick Win 3: Revenue Risk Estimator, Clear Pricing Caps & `/vs/brokentube`
- **3A. Editable `$` Revenue at Risk Estimator**
  - `src/lib/dashboard/revenue-estimate.ts` — `computeRevenueRiskEstimate()` (excludes `needs_manual_check`, handles `< 50` delta views cold start)
  - `src/components/dashboard/fix-queue.tsx` — added editable `Est. Earnings / Click` (`$0.05`–`$2.00`, default `$0.20`), `Est. Monthly Revenue at Risk`, cold-start fallback copy, and `Estimate` disclaimer
- **3B. Concrete Beta Pricing Caps & Annual Discount Copy**
  - `app/page.tsx` — updated Free Scan hero copy, added planned post-beta tier caps (`Free Scan`, `Creator ~$19/mo or ~$15/mo yearly`, `Pro ~$39/mo or ~$31/mo yearly`), preserved beta disclaimers and CTAs, and linked `/vs/brokentube`
- **3C. `/vs/brokentube` SEO Comparison Page**
  - `app/vs/brokentube/page.tsx` — Server Component comparison page with `SoftwareApplication` JSON-LD
  - `app/sitemap.ts` & `src/components/site-shell.tsx` — added `/vs/brokentube` to sitemap, header nav, and footer

---

## 2. YouTube Data API v3 Quota Cost per Free Scan

- `channels.list`: **1 unit**
- `playlistItems.list`: **1–5 units** (1 unit per 50 video IDs, up to 250 recent uploads)
- `videos.list`: **1–5 units** (1 unit per 50 video IDs)
- **Total per Free Scan:** **3–11 quota units** (`search.list` is never used).

---

## 3. Supabase SQL Migration to Run

Please run the following new migration in your **Supabase SQL Editor** before using Share Report links in production:
- `supabase/migrations/0005_channel_share_links.sql`

---

## 4. `/vs/brokentube` Competitor Facts to Double-Check Before Enabling Indexing

Before setting `NEXT_PUBLIC_ALLOW_INDEXING=true`, verify these BrokenTube product details on `/vs/brokentube`:
1. BrokenTube uses Google OAuth + a Chrome extension for bulk description updates.
2. BrokenTube supports pinned comment scanning and Amazon product/stock checks.
3. BrokenTube pricing is described neutrally as `"Subscription tiers based on channel/scan volume"` (no specific dollar amount or third-party tracker claims).

---

## 5. Verification Results

- `npm test`: **59/59** passed (`9` suites, `0` failed)
- `npm run lint`: passed (`eslint`, exit code `0`)
- `npx tsc --noEmit`: passed (exit code `0`)
- `npm run build`: passed (`next build`, exit code `0`; `/` and `/vs/brokentube` built as `○ (Static)`)
