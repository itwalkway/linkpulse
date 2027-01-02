# LinkPulse Update Report — Bare-Domain Prose Extraction Fix (`BeamNG.drive`)

**Date:** 2026-12-20  
**Commit:** `af05a9e` (`main`)

---

## 1. Issue Summary

During a live scan of `@mattvidpro` (video `IMpOxKCx0zo`), plain-text `"screen sharing in BeamNG.drive and GTA VI"` was extracted as `https://beamng.drive`, which failed DNS and appeared in the Priority Fix Queue as `"Broken (Retry Pending) — DNS resolution failed for host: beamng.drive"`.

---

## 2. Root Cause

In `src/lib/scanner/extractor.ts`, schemeless tokens without `www.` were only validated against `tldInfo.isIcann` (plus capitalized `Word.Word`). Because `.drive` and `.md` are valid ICANN TLDs, plain-text product/file names like `BeamNG.drive` and `README.md` passed `isIcann` and were converted into `https://...` URLs.

---

## 3. Changes Implemented

| File | Change |
| :--- | :--- |
| `src/lib/scanner/extractor.ts` | Added `BARE_NO_PATH_TLDS` (`com`, `org`, `net`, `edu`, `gov`, `io`, `ai`, `co`, `tech`, `dev`, `gg`, `so`, `be`, `ly`, `me`, `us`, `uk`, `ca`, `de`, `fr`, `au`, `co.uk`, `com.au`) and required schemeless, pathless, `www.`-less tokens to match `BARE_NO_PATH_TLDS`. Explicit URLs (`https://beamng.drive`, `www....`) and path-based bare domains (`beamng.drive/mods`, `instagram.com/mattvidpro`, `solid.tech/matt`) continue to extract normally. |
| `src/lib/scanner/scanner.test.ts` | Added unit tests confirming `BeamNG.drive`, `Next.js`, `Node.js`, and `README.md` are ignored while `https://beamng.drive`, `beamng.drive/mods`, `make.com`, `solid.tech/matt`, and `instagram.com/mattvidpro` are extracted. |

---

## 4. Verification

- `npm test` — **48/48** unit tests passed across 5 suites.
- `npm run lint` — Passed with 0 errors.
- `npm run build` — Passed cleanly across all 22 routes.
- Pushed to `https://github.com/itwalkway/linkpulse` (`main`, commit `af05a9e`).
