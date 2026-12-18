# LinkPulse — Lean P0 Product Requirements Document (PRD)

## 1. Overview & Core Promise

**Product Name:** LinkPulse  
**Target Audience:** Tech & SaaS YouTubers (10k–250k subscribers) with evergreen tutorials, product reviews, and resource-heavy video descriptions.  
**Core Promise:** *"Find silent affiliate revenue leaks across your old YouTube videos without changing a single link or giving OAuth access."*

Creators regularly lose affiliate commissions and audience trust when sponsor domains expire, SaaS programs change URLs, redirects strip affiliate query parameters, or Discord/Drive/Notion resource links break. LinkPulse monitors public YouTube channel descriptions using zero-OAuth public data and surfaces an actionable, prioritized fix queue.

---

## 2. P0 Scope & Core Features

### 2.1 Public Channel Free Scan (Zero-Login Onboarding)
- Users enter a YouTube channel handle (`@handle`), channel URL, or channel ID on the landing page.
- No login or OAuth required to run an initial scan.
- Scans the channel's **last ~50 videos** and generates a shareable/claimable scan report (`/scan/[id]`).

### 2.2 Quota-Efficient YouTube Data API v3 Sync
- Fetch the channel's `uploads` playlist ID, then paginate **`playlistItems.list`** + **`videos.list`** to retrieve video metadata, view counts, and full descriptions.
- **Strictly avoid `search.list`** (100 quota units/call) to preserve YouTube API quota.

### 2.3 Smart Link Extraction, Filtering & Typo Detection
- **Link Extraction:** Parse all URLs from video descriptions along with their surrounding **description line snippet** for context.
- **Typo Detector:** Flag malformed URLs, missing/broken protocols, or common domain typos before/during checking.
- **Social Link Filtering:** Filter out standard social profile links (e.g., X/Twitter, Instagram, LinkedIn, TikTok, Facebook, GitHub profiles) from revenue-leak noise so creators focus on affiliate, sponsor, and resource links.

### 2.4 Platform-Specific Resource Checks
Dedicated health checks for common creator resource links:
- **Discord:** Detect expired or invalid invite links.
- **Google Drive:** Detect inaccessible, deleted, or permission-restricted files/folders.
- **Notion:** Detect private, unpublished, or 404 Notion pages.
- **`goo.gl`:** Flag deprecated `goo.gl` dynamic links.

### 2.5 Manual Redirect-Chain Hop Tracking & Affiliate Param Stripping
- Follow HTTP redirects **manually hop-by-hop** (with SSRF validation on every hop and a bounded max-hop limit) rather than blind auto-following.
- Record the full redirect chain (`initial URL -> intermediate hops -> final URL`).
- **Affiliate Parameter Stripping Detection:** Compare query parameters on the initial URL against the final destination URL to detect when a redirect drops key tracking parameters:
  - `?ref`
  - `?via`
  - `?aff`
  - `?fp_ref`
  - `?tag`
  - `?utm_source`

### 2.6 Link Health Classification & 2-Stage Retry
- **Basic Soft-404 HTML Heuristics:** Inspect `200 OK` HTML responses for common dead-page signals (e.g., "page not found", "404", "no longer available", "expired").
- **2-Stage Retry:** A link that fails on initial check is marked as suspect/retrying and re-checked **6–12 hours later** before being promoted to **`Confirmed Broken`**, preventing transient network blips from triggering false alarms.
- **`Needs Manual Check`:** Responses returning `403`, `429`, or Cloudflare/anti-bot challenges are classified as `Needs Manual Check` rather than `Confirmed Broken`.

### 2.7 Priority Fix Queue & Impact Estimation
- **Vendor / URL Grouping:** Group broken or leaking links by vendor domain or exact URL so a creator can see every video affected by a single broken affiliate/resource link in one place.
- **Actionable Context:** Each item displays the **description line snippet** where the link appears and a **direct YouTube Studio edit link** for the affected video.
- **View Velocity & Editable CTR Estimate:** Track **View Velocity** (delta views between syncs) per video and pair it with an **editable CTR estimate** so creators can prioritize fixes on high-traffic evergreen videos first.

### 2.8 Account Claiming, Cron Batching & Notifications
- **Supabase Auth (Claim Scan):** Creators can sign up / sign in via Supabase Auth to claim an existing public scan and enable ongoing monitoring.
- **Cron Batching:** Scheduled background jobs (Vercel Cron) batch channel re-syncs, link re-checks, and 2-stage retry evaluations.
- **Resend Email Notifications:**
  - **Deduplicated Alerts:** Send email alerts via Resend only when newly `Confirmed Broken` or param-stripped links are detected (no repeat spam for already-reported issues).
  - **Weekly All-Clear Digest:** Send a weekly summary email confirming monitored channels are healthy when no new issues exist.

---

## 3. Non-Goals (Explicitly Out of Scope for P0)

Do **NOT** build any of the following in P0:
- **OAuth YouTube Write Access:** No requesting YouTube OAuth scopes or editing video descriptions on the user's behalf.
- **Link Shortener:** No custom short-link wrapping or redirect proxy (`linkpulse.co/...`).
- **Billing Gateway in P0:** No Stripe/Paddle checkout or subscription gating in P0 (tracked in `LAUNCH_CHECKLIST.md` for post-P0).
- **Amazon Scraping:** No scraping Amazon product pages, stock status, or Associates availability.
- **AI Features:** No LLM summaries, AI link replacement suggestions, or chat interfaces.
- **Multi-User Team Roles:** Single-owner accounts only; no workspaces, invites, or RBAC.
