# LinkPulse Launch Checklist

## 1. Now (Vercel Preview Validation — `.vercel.app`)

Use this phase for zero-cost validation on a temporary `*.vercel.app` URL with **no custom domain**, **no live Resend domain**, and **no payment gateway**.

- [ ] **Supabase SQL Migrations:** Run [0001_init.sql](supabase/migrations/0001_init.sql), [0002_rls_and_indexes.sql](supabase/migrations/0002_rls_and_indexes.sql), [0003_profile_settings.sql](supabase/migrations/0003_profile_settings.sql), and [0004_authenticated_grants.sql](supabase/migrations/0004_authenticated_grants.sql) in order in Supabase SQL Editor.
- [ ] **Vercel Environment Variables:** Set the following in Vercel Project Settings → Environment Variables (Preview & Production):
  - `NEXT_PUBLIC_APP_URL` = your temporary `https://<project>.vercel.app` URL
  - `NEXT_PUBLIC_ALLOW_INDEXING` = `false` (keeps `robots.txt` disallowing `/` and `X-Robots-Tag: noindex, nofollow` active)
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` (Server-only; never `NEXT_PUBLIC_`)
  - `YOUTUBE_API_KEY`
  - `CRON_SECRET` (random high-entropy string for `/api/cron/monitor`)
  - *(Optional)* `RESEND_API_KEY` and `EMAIL_FROM` — safe to omit during preview validation; `/api/cron/monitor` skips email sending gracefully when unset.
- [ ] **Supabase Auth Redirect URLs:** Add `https://<project>.vercel.app/auth/callback` to Supabase Authentication → URL Configuration → Redirect URLs.
- [ ] **Hobby Plan Cron Note:** No `vercel.json` cron is configured by default so Hobby deployments never fail cron-frequency validation. Trigger `/api/cron/monitor` manually with `Authorization: Bearer $CRON_SECRET` (or add a once-daily Hobby cron `"0 9 * * *"` later if needed).
- [ ] **Smoke Test on `.vercel.app`:**
  - Run a Free Scan on a public channel and verify `/scan/[id]?t=...` renders and rejects missing/tampered tokens.
  - Sign up / sign in and claim the scan into `/dashboard/channels/[id]`.
  - Confirm `X-Robots-Tag: noindex, nofollow` is present on `.vercel.app` responses.

---

## 2. Later (After Paid Demand — Production Launch)

Only execute these steps once the product is validated and ready for public indexing and paid users:

- [ ] **Custom Domain Setup:** Attach the production custom domain in Vercel and update `NEXT_PUBLIC_APP_URL` to `https://yourdomain.com`.
- [ ] **Enable Search Indexing:** Set `NEXT_PUBLIC_ALLOW_INDEXING=true` in Vercel Production env (keeping `false` on Preview deployments). Verify `/robots.txt`, `/sitemap.xml`, and `X-Robots-Tag` on `/dashboard/*`, `/auth/*`, `/settings/*`, and `/scan/*`.
- [ ] **Search Console & Bing Webmaster Tools:** Verify domain ownership and submit `https://yourdomain.com/sitemap.xml` to Google Search Console and Bing Webmaster Tools.
- [ ] **Live Resend Domain DNS Verification:** Add a verified sending domain in Resend (SPF, DKIM, DMARC DNS records) and configure `RESEND_API_KEY` + `EMAIL_FROM` (e.g., `LinkPulse <alerts@yourdomain.com>`).
- [ ] **Payment Gateway Integration:** Integrate live billing (e.g., Paddle) with webhook verification, plan enforcement (`free` / `creator` / `pro`), and customer portal.
- [ ] **Scheduled Cron Upgrade:** Configure Vercel Cron on a Pro plan (or external scheduler) for regular 6–12h 2-stage retry processing and weekly All-Clear digests.
