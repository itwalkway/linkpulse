# LinkPulse Update Report — Soft-404 Visible Text, YouTube Redirects & Affiliate Params

**Date:** 2026-12-20  
**Commit:** `473b1aa` (`main`)

---

## 1. Issues Addressed (Caught on `@jonocatliff`)

1. **False Soft-404 on Skool Signup (`jonocatliff.com/go/skool/... → skool.com/signup?ref=...`):**  
   `detectSoft404` previously matched `\baccount suspended\b` inside raw `<script>` / Next.js hydration payloads rather than visible page text.
2. **YouTube Short-Link Redirect Noise (`jonocatliff.com/youtube/... → youtube.com/watch?v=...`):**  
   12 branded short-links resolving to YouTube videos were flagged as cross-domain `Redirected` warnings in the Priority Fix Queue.
3. **Intentional Affiliate, Partner & Community Redirects Flagged:**  
   Redirects carrying `via`, `invite_code`, `ps_partner_key`, `ps_xid`, `pscd`, `gsxid`, `gspk`, `gspartnerkey`, `utm_creator`, `utm_category=af`, `utm_medium=partnerz`, `utm_source=affiliates_partnerstack`, or `utm_source` + `utm_campaign` were flagged as cross-domain `Redirected` items.

---

## 2. Changes Implemented

| File | Change |
| :--- | :--- |
| `src/lib/scanner/checker.ts` | Added `extractVisibleTextForSoft404(html)` to extract `<title>` and strip HTML comments, `<script>`, `<style>`, `<noscript>`, `<template>`, `<svg>`, and tags before running `SOFT_404_PATTERNS`. Added `YOUTUBE_ROOT_DOMAINS` (`youtube.com`, `youtu.be`) to classify YouTube redirects as `healthy` (`"YouTube redirect"`). Expanded `AFFILIATE_TRACKING_PARAMS` and `isOfficialAffiliateTrackingHop` for PartnerStack/affiliate/community params while keeping bare cross-domain redirects (e.g. `zapier.com/`) flagged as `redirect_changed`. |
| `src/lib/scanner/extractor.ts` | Added `invite_code`, `ps_partner_key`, `ps_xid`, `pscd`, `gsxid`, `gspk`, `gspartnerkey`, and `utm_creator` to `AFFILIATE_PARAM_KEYS`. |
| `src/lib/scanner/scanner.test.ts` | Added unit tests for hydration-only vs visible Soft-404s, custom short-links redirecting to YouTube, and affiliate/partner redirects vs bare `zapier.com/` jumps. |

---

## 3. Verification

- `npm test` — **46/46** unit tests passed across 5 suites.
- `npm run lint` — Passed with 0 errors.
- `npm run build` — Passed cleanly across all 22 routes.
- Pushed to `https://github.com/itwalkway/linkpulse` (`main`, commit `473b1aa`).
