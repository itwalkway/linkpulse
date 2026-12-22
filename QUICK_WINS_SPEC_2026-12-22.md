# LinkPulse Pre-VPS Quick Wins Specification

**Date:** 2026-12-22  
**Scope:** 3 pre-VPS Quick Wins (Smarter Free Scan Sampling, Zero-OAuth Delegation & Share Tools, Revenue Risk Estimator + Pricing Caps + `/vs/brokentube`)

---

## 1. Quick Win 1: Smarter Free Scan Video Sampling

### Current Behavior
- `src/lib/scanner/youtube.ts` (`syncYouTubeChannel`) paginates `playlistItems.list` up to `maxVideos` (50 for `/api/scan/free`) and calls `videos.list` (1 batch of 50 IDs).
- This only inspects the 50 newest uploads, where link rot is rare compared to older evergreen videos.

### Design
- Add `selectRepresentativeVideos<T extends { youtubeVideoId: string; publishedAt: string | null; viewCount: number }>(videos: T[], options?: { totalLimit?: number; newestCount?: number; topViewedCount?: number; oldestCount?: number }): T[]` in `src/lib/scanner/youtube.ts` (or a dedicated pure helper imported by `youtube.ts`).
- When `samplingMode === "representative"` (used by `app/api/scan/free/route.ts`):
  1. Fetch up to **250** recent upload video IDs via `playlistItems.list` (max 5 pages × 50 items = **5 units**; stops early if channel has ≤250 videos).
  2. Fetch metadata & `statistics.viewCount` via batched `videos.list` (50 IDs per call, max 5 calls = **5 units**).
  3. Run `selectRepresentativeVideos(videos)` to select up to **50** unique videos:
     - Up to **15 newest** by `publishedAt` descending.
     - From remaining videos: up to **20 highest `viewCount`** + up to **15 oldest** by `publishedAt` ascending (deduplicated).
     - Fill any remaining slots up to 50 from leftover remaining videos sorted by `viewCount` descending.
     - If channel has ≤50 videos, return all deduplicated videos.
- **YouTube Data API v3 Quota Cost per Free Scan:**
  - `channels.list`: **1 unit**
  - `playlistItems.list`: **1–5 units** (1 unit per 50 videos, up to 250 recent uploads)
  - `videos.list`: **1–5 units** (1 unit per 50 video IDs)
  - **Total:** **3–11 quota units** per Free Scan (never uses `search.list`, which costs 100 units/call).
- Update copy in `app/page.tsx`, `app/tools/youtube-broken-link-checker/page.tsx`, and `src/components/free-scan-form.tsx` to describe the 50-video representative mix (15 newest + 35 top-view & older videos from up to ~250 recent uploads).

---

## 2. Quick Win 2: Zero-OAuth Fixing & Delegation Tools

### 2A. Safe CSV Export (`/api/channels/[id]/export`)
- New Route Handler: `app/api/channels/[id]/export/route.ts` (`GET`).
- Auth & Ownership: `createSupabaseServerClient()`, `supabase.auth.getUser()` (401 if unauthenticated), verify `channels` row exists with `owner_id = user.id` (404 if not found/owned).
- Query `tracked_links` + `video_links` + `videos` for `channel_id = id` (excluding `is_monitored = false`? Include all monitored links—active, fixed, ignored—with `State` column `Active` / `Fixed` / `Ignored`).
- Pure CSV helper `src/lib/export/csv.ts`:
  - `escapeCsvCell(value)`: neutralizes formula injection by prefixing values starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`, then applies RFC 4180 quoting for `"`, `,`, `\n`, `\r`.
  - Columns: `Status`, `Flagged URL`, `Reason`, `Vendor Domain`, `Video Title`, `Video URL`, `Line`, `Snippet`, `Views`, `Last Checked`, `State`.
- Headers:
  - `Content-Type: text/csv; charset=utf-8`
  - `Content-Disposition: attachment; filename="linkpulse-<safe-slug>.csv"`
  - `Cache-Control: no-store`
- Add `Export CSV` link/button in `app/dashboard/channels/[id]/page.tsx` header alongside `SyncChannelButton`.

### 2B. One-Click "Find / Replace" Copy Helper (`src/components/dashboard/fix-queue.tsx`)
- Inside each expanded issue card in `PriorityFixQueue`, add a compact Zero-OAuth helper bar:
  - Optional collapsible/inline `"New URL (optional)"` text input.
  - `"Copy Find/Replace"` button copying a plain-text checklist:
    - Old URL, optional New URL, and each affected video's title, watch URL (`https://www.youtube.com/watch?v=...`), and line number(s).
  - Brief `"Copied!"` feedback (2s) with graceful clipboard error message if `navigator.clipboard` fails.

### 2C. Read-Only Shareable Report Link (`/share/[token]`)
- New SQL migration: `supabase/migrations/0005_channel_share_links.sql`:
  - `public.channel_share_links`: `id uuid primary key default gen_random_uuid()`, `channel_id uuid not null references public.channels(id) on delete cascade`, `token_hash text not null unique`, `created_by uuid not null references auth.users(id) on delete cascade`, `created_at timestamptz not null default now()`, `revoked_at timestamptz null`.
  - Index on `(channel_id, revoked_at)`.
  - RLS enabled; owner-only `SELECT`/`INSERT`/`UPDATE`/`DELETE` policies checking `exists (select 1 from public.channels c where c.id = channel_share_links.channel_id and c.owner_id = auth.uid())`.
  - `revoke all on table public.channel_share_links from anon;` and `grant select, insert, update, delete on table public.channel_share_links to authenticated;`.
- Token helper in `src/lib/security/tokens.ts`: `generateShareToken()` using `randomBytes(24).toString("base64url")`, hashed with existing `sha256Hex()`.
- Server Actions in `app/dashboard/actions.ts`:
  - `createOrRotateShareLinkAction(channelId)`: verifies auth + channel ownership, revokes any active `revoked_at is null` share link for `channelId`, inserts new `token_hash`, returns `{ ok, shareUrl?, error? }` (surfacing a clear message if migration `0005` hasn't been applied yet).
  - `revokeShareLinkAction(channelId)`: verifies auth + channel ownership, sets `revoked_at = now()` on active links for `channelId`.
- UI control: `ShareReportButton` (`src/components/dashboard/share-button.tsx`) in `app/dashboard/channels/[id]/page.tsx` showing whether an active link exists, allowing Generate/Rotate + Copy + Revoke.
- Public read-only page: `app/share/[token]/page.tsx`:
  - `robots: { index: false, follow: false }` metadata + `/share` added to `NOINDEX_PREFIXES` in `proxy.ts`.
  - Validates token format, looks up `sha256Hex(token)` where `revoked_at is null` via `getSupabaseAdmin()`, returns `notFound()` if missing/revoked.
  - Renders **only** non-sensitive read-only report data (channel title/handle, last synced date, summary counts, severity-sorted active fix queue with video title, watch URL, line number, views, status, flagged URL, reason). Zero owner email, user ID, settings, or mutating actions.

---

## 3. Quick Win 3: Estimated `$` Revenue at Risk, Clear Pricing Caps & `/vs/brokentube`

### 3A. Editable `$` Revenue at Risk Estimator
- Pure helper: `src/lib/dashboard/revenue-estimate.ts`:
  - `REVENUE_RISK_STATUSES = new Set(["confirmed_broken", "suspect_fail", "soft_404", "param_dropped", "special_rot"])` (explicitly excludes `needs_manual_check`, `redirect_changed`, `format_typo` from broken-revenue loss).
  - `computeRevenueRiskEstimate(items, ctrPercent, epcDollars)`:
    - Sums `combinedVelocity30d` and `combinedViews` across `REVENUE_RISK_STATUSES` items.
    - When `affectedDeltaViews < 50` (Day-1 cold start), marks `isColdStart: true` so the UI displays `"Velocity building (check back after next sync)"` alongside `affectedTotalViews` instead of misleading `~$0`.
    - Otherwise computes `estimatedMonthlyClicks = Math.round((affectedDeltaViews * ctrPercent) / 100)` and `estimatedMonthlyRevenue = Number((estimatedMonthlyClicks * epcDollars).toFixed(2))`.
- UI in `src/components/dashboard/fix-queue.tsx`:
  - Add editable **Est. Earnings / Click ($)** input/slider (default `$0.20`, range `$0.05`–`$2.00`, step `$0.05`) beside `CTR Estimate`.
  - Show `Estimate` badge + `"Illustrative estimate from your editable assumptions — not actual revenue data."`

### 3B. Concrete Beta Pricing Caps & Annual Discount Copy (`app/page.tsx`)
- Keep Beta disclaimers and existing CTAs (`#free-scanner`, `/auth/signup?plan=creator`, `/auth/signup?plan=pro`).
- Update tier bullet points & pricing copy to concrete planned post-beta targets:
  - **Free Scan (`$0`)**: 1 public scan · 50-video mix (15 newest + 35 top-view/older) · vendor-grouped queue · no login or OAuth.
  - **Creator (Beta) (`~$19/mo` or `~$15/mo billed yearly`)**: Planned post-beta caps — up to 3 channels · up to 500 monitored videos/mo · weekly auto-checks · 2-stage retry & deduped alerts · CSV export, Find/Replace helper & shareable report links · Weekly All-Clear digest.
  - **Pro (Beta) (`~$39/mo` or `~$31/mo billed yearly`)**: Planned post-beta caps — up to 10 channels · up to 2,000 monitored videos/mo · 48h/daily check target · deeper back-catalog coverage · redirect & param history.

### 3C. `/vs/brokentube` SEO Comparison Page
- Add `app/vs/brokentube/page.tsx` matching `/vs/geniuslink` & `/vs/tubebuddy` (Server Component, canonical `/vs/brokentube`, `SoftwareApplication` JSON-LD).
- Add `/vs/brokentube` to `app/sitemap.ts` and `SiteFooter` (`src/components/site-shell.tsx`).
- Factual, balanced comparison: LinkPulse (zero Google OAuth, no Chrome extension, affiliate `param_dropped` leak detection, visible-text Soft-404 & `Needs Manual Check` filtering, flat pricing) vs BrokenTube (pinned comment scanning, Amazon product/stock checks, Chrome extension bulk replace, Google OAuth workflow). No absolutes or third-party tracker references.
