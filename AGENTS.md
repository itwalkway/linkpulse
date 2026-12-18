# AGENTS.md — Engineering Rules & Architecture Guardrails

All code changes in this repository MUST strictly adhere to the rules below.

---

## 1. Tech Stack

- **Framework:** Next.js (App Router)
- **Language:** TypeScript with `"strict": true`
- **Styling & UI:** Tailwind CSS + shadcn/ui
- **Validation:** Zod (all API inputs, environment variables, and external payloads)
- **Database & Auth:** Supabase (`@supabase/ssr` for server/client session handling)
- **Email:** Resend
- **Hosting & Scheduling:** Vercel (including Vercel Cron)

---

## 2. Security Rules

### 2.1 Strict SSRF Protection (All Outbound Fetches)
Every server-side outbound HTTP request (link checker, redirect follower, resource inspector) MUST enforce SSRF protection:
- Allow only `http:` and `https:` schemes.
- Block `localhost`, loopback (`127.0.0.0/8`, `::1`), private IPv4 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), private/ULA IPv6 (`fc00::/7`), link-local (`169.254.0.0/16`, `fe80::/10`), and other non-routable/reserved ranges (e.g., `0.0.0.0/8`, `100.64.0.0/10`, multicast).
- **Validate every redirect hop:** Do NOT use blind auto-follow (`redirect: 'follow'`). Handle redirects manually (`redirect: 'manual'`), resolve/validate the target host/IP before each hop, and enforce a strict max-hop limit and request timeout.

### 2.2 Secrets & Supabase Security
- **Service Role Key:** `SUPABASE_SERVICE_ROLE_KEY` is strictly server-only. Never import it in Client Components, never prefix it with `NEXT_PUBLIC_`, and never expose it to browser bundles.
- **Row Level Security (RLS):** RLS MUST be enabled on **every** Supabase table, with explicit least-privilege policies.
- **No Mock/Demo Data:** Never hardcode mock stats, fake scan results, or placeholder metrics anywhere in the application.

---

## 3. SEO & Indexing Rules

- **Public Marketing & Tool Pages:** `/`, `/tools/*`, `/vs/*`, and `/for/*` MUST be implemented as **Server Components / SSG** for fast crawlable HTML, using small **Client Islands** only for interactive forms or inputs.
- **Noindex Enforcement:** Apply `X-Robots-Tag: noindex, nofollow` HTTP headers on:
  - All preview / `.vercel.app` hosts
  - Private or ephemeral routes: `/dashboard`, `/auth`, `/settings`, and `/scan/[id]`

---

## 4. Scope Discipline & Verification

- **Minimal Step-Scoped Changes:** Implement only what is required for the current step. Do not add unrequested features, speculative abstractions, or out-of-scope refactors.
- **Verify After Every Step:** Run TypeScript typechecking (`npx tsc --noEmit`) and/or production build (`npm run build`) after each implementation step and resolve all errors before moving on.
- **Deferred Production Items:** Track deferred production launch tasks—such as custom domain setup, live Resend domain DNS verification, and live billing integration (e.g., Paddle)—in `LAUNCH_CHECKLIST.md` rather than implementing them prematurely in P0.
