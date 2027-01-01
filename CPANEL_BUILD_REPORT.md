# DescRadar HostSeba cPanel Build Report

**Target Build URL:** `https://descradar.com`  
**Build Indexing Flag:** `NEXT_PUBLIC_ALLOW_INDEXING=false`  
**Status:** Standalone bundle built, verified, and ready to upload (NOT uploaded; no secrets bundled)

---

## 1. Files Changed

- `next.config.ts` — enabled `output: "standalone"` and `images: { unoptimized: true }`; preserved `cacheComponents`, `partialPrefetching`, `turbopack`, and all `headers()` security headers
- `.gitignore` — ignored `/deploy_cpanel/`, `*.tar.gz`, and `descradar-cpanel.tar.gz`
- `eslint.config.mjs` — added `deploy_cpanel/**` to `globalIgnores` so `eslint` skips local cPanel build artifacts
- `scripts/build-cpanel.ps1` — reusable PowerShell packager script that overrides `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_ALLOW_INDEXING` in-process, runs `npm run build`, copies `.next/standalone`, `.next/static`, and `public` (if present), strips `.env*`, creates `descradar-cpanel.tar.gz` via `tar.exe`, and verifies archive contents
- `CPANEL_BUILD_REPORT.md` — this report

---

## 2. Generated Bundle & Archive Verification

- **Archive Path:** `D:\pproject\LinkPulse\descradar-cpanel.tar.gz`
- **Archive Size:** **5.69 MB**
- **Root Layout Check (`tar.exe -tzf`):**
  - `server.js` at archive root: **True**
  - `.next/static/`: **True**
  - `node_modules/`: **True**
  - `.env*` files inside archive: **0**
- **URL Bake Check (`deploy_cpanel/.next`):**
  - `linkpulse-r8gk.vercel.app` matches: **0**
  - `https://descradar.com` matches: **82** (baked into `index.html`, `auth.html`, `dashboard.html`, `index.rsc`, etc.)
- **Native / Platform Binary Warning:**
  - `tar.exe` detected 6 Windows-native `@img/sharp-win32-x64` entries (`./node_modules/@img/sharp-win32-x64/lib/sharp-win32-x64-0.35.6.node`) traced automatically by Next.js.
  - Because `images: { unoptimized: true }` is set in `next.config.ts`, Next.js will not invoke `sharp` for runtime image optimization on CloudLinux. (If you ever remove `unoptimized: true`, install `@img/sharp-linux-x64` on the cPanel Node.js environment.)

---

## 3. How `.next/standalone/server.js` Handles `PORT` & `HOSTNAME`

Inspected `.next/standalone/server.js` (lines 8–9 and 22–34):
```js
const currentPort = parseInt(process.env.PORT, 10) || 3000
const hostname = process.env.HOSTNAME || '0.0.0.0'
```
- `server.js` reads `process.env.PORT` (defaulting to `3000`) and `process.env.HOSTNAME` (defaulting to `'0.0.0.0'`), then calls `startServer({ dir, isDev: false, config: nextConfig, hostname, port: currentPort, allowRetry: false, keepAliveTimeout })`.
- **HostSeba cPanel / CloudLinux Passenger Note:** CloudLinux Node.js Selector (Phusion Passenger) passes `PORT` automatically to the startup file (`server.js`). Leaving `HOSTNAME` unset (so it binds `'0.0.0.0'`) or setting `HOSTNAME=127.0.0.1` if required by Passenger works cleanly with `server.js`.

---

## 4. Environment Variable Keys for HostSeba cPanel

Add these exact **key names** in **cPanel → Setup Node.js App → Environment variables** (do NOT upload `.env.local`):

- `NEXT_PUBLIC_APP_URL` (`https://descradar.com`)
- `NEXT_PUBLIC_ALLOW_INDEXING` (`false` for trial, `true` when ready for indexing)
- `NEXT_PUBLIC_SUPPORT_EMAIL` *(optional)*
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `YOUTUBE_API_KEY`
- `CRON_SECRET`
- `RESEND_API_KEY` *(optional)*
- `EMAIL_FROM` *(optional, e.g., `DescRadar <alerts@descradar.com>`)*
- `ADMIN_BYPASS_EMAILS` *(optional)*

---

## 5. Verification Results

- `npm test`: **59/59** passed (`9` suites, `0` failed)
- `npm run lint`: passed (`eslint`, exit code `0`)
- `npx tsc --noEmit`: passed (exit code `0`)
- `npm run build` (via `scripts/build-cpanel.ps1`): passed (`next build`, exit code `0`)
