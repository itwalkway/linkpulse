import http from "node:http";
import https from "node:https";
import { getDomain } from "tldts";
import type { LinkCategory } from "./extractor";
import { SsrfBlockedError, validateUrlForFetch, type DnsLookupFn } from "./ssrf";

export type LinkHealthStatus =
  | "pending"
  | "healthy"
  | "suspect_fail"
  | "confirmed_broken"
  | "needs_manual_check"
  | "redirect_changed"
  | "param_dropped"
  | "soft_404"
  | "special_rot"
  | "format_typo";

export interface RedirectHop {
  url: string;
  status: number;
}

export interface LinkCheckInput {
  url: string;
  linkCategory: LinkCategory;
  previousFailStreak?: number;
  previousFinalUrl?: string | null;
  hasFormatTypo?: boolean;
  typoReason?: string | null;
}

export interface LinkCheckResult {
  status: LinkHealthStatus;
  httpStatus: number | null;
  finalUrl: string | null;
  redirectChain: RedirectHop[];
  originalParams: string[];
  droppedParams: string[];
  failStreak: number;
  statusReason: string | null;
  nextRecheckAt: string | null;
  isShortener?: boolean;
  shortenerLabel?: string | null;
}

export interface CheckBatchOptions {
  concurrency?: number;
  perDomainDelayMs?: number;
  maxHops?: number;
  timeoutMs?: number;
  dnsLookup?: DnsLookupFn;
  fetchImpl?: typeof fetch;
}

const TRACKED_AFFILIATE_PARAMS = [
  "ref",
  "via",
  "aff",
  "fp_ref",
  "fpr",
  "tag",
  "utm_source",
  "ps_partner_key",
  "aff_id",
  "offer_id",
  "invite_code",
  "gspk",
] as const;

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const MAX_HTML_BYTES = 30 * 1024; // ~30KB
const RETRY_DELAY_MS = 8 * 60 * 60 * 1000; // +8 hours

const SOFT_404_PATTERNS: RegExp[] = [
  /\bpage not found\b/i,
  /\bno longer available\b/i,
  /\bdomain(?: is)? for sale\b/i,
  /\baccount suspended\b/i,
  /\boffer expired\b/i,
  /\bthis page doesn['’]t exist\b/i,
  /\b404\s*[-–—|:]\s*(?:not found|page not found)\b/i,
];

const CLOUDFLARE_MARKERS: RegExp[] = [
  /attention required!\s*\|\s*cloudflare/i,
  /just a moment\.\.\./i,
  /checking your browser before accessing/i,
  /cf-chl-bypass/i,
  /enable javascript and cookies to continue/i,
];

const KNOWN_URL_SHORTENERS = new Set([
  "bit.ly",
  "vist.ly",
  "tinyurl.com",
  "ow.ly",
  "buff.ly",
  "rb.gy",
  "cutt.ly",
  "is.gd",
  "t.co",
  "lnkd.in",
  "geni.us",
  "amzn.to",
  "youtu.be",
  "shorturl.at",
  "rebrand.ly",
  "t.ly",
  "s.id",
  "bl.ink",
  "clck.ru",
  "s.id",
  "s.gy",
  "v.gd",
]);

function normalizeDomain(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./, "");
}

export function getRegistrableDomain(hostname: string): string {
  const lower = hostname.toLowerCase();
  return getDomain(lower) ?? normalizeDomain(lower);
}

export function isKnownShortenerHost(hostname: string): boolean {
  const norm = normalizeDomain(hostname);
  const root = getRegistrableDomain(hostname);
  return KNOWN_URL_SHORTENERS.has(norm) || KNOWN_URL_SHORTENERS.has(root);
}

/**
 * Detect whether tracked affiliate query parameters present on `initialUrl`
 * were stripped by the time the chain reached `finalUrl`.
 */
export function detectParamStripping(
  initialUrl: string,
  finalUrl: string
): { originalParams: string[]; droppedParams: string[] } {
  let start: URL;
  let end: URL;
  try {
    start = new URL(initialUrl);
    end = new URL(finalUrl);
  } catch {
    return { originalParams: [], droppedParams: [] };
  }

  const startKeys = new Set(
    Array.from(start.searchParams.keys()).map((k) => k.toLowerCase())
  );
  const endKeys = new Set(
    Array.from(end.searchParams.keys()).map((k) => k.toLowerCase())
  );

  const originalTracked = TRACKED_AFFILIATE_PARAMS.filter((p) =>
    startKeys.has(p)
  );
  const droppedParams = originalTracked.filter((p) => !endKeys.has(p));

  return {
    originalParams: Array.from(startKeys),
    droppedParams,
  };
}

const BRANDED_REDIRECT_PREFIXES = new Set([
  "go",
  "link",
  "links",
  "get",
  "try",
  "r",
  "trk",
  "click",
  "url",
  "go2",
]);

const CAMPAIGN_PARAM_KEYS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "ref",
  "via",
  "aff",
  "fp_ref",
  "fpr",
  "tag",
]);

const AFFILIATE_ROUTER_DOMAINS = new Set([
  "partnerlinks.io",
  "impact.com",
  "sjv.io",
  "pxf.io",
  "pntrs.com",
  "awin1.com",
  "shareasale.com",
  "grsm.io",
  "go2cloud.org",
  "8odi.net",
  "evyy.net",
  "7eer.net",
  "ojrq.net",
  "tkqlhce.com",
  "anrdoezrs.net",
  "dpbolvw.net",
  "jdoqocy.com",
  "kqzyfj.com",
]);

const AFFILIATE_TRACKING_DOMAINS = new Set([
  "hostg.xyz",
  "cj.com",
  "clickbank.net",
  "digistore24.com",
  ...AFFILIATE_ROUTER_DOMAINS,
]);

const AFFILIATE_TRACKING_PARAMS = [
  "ref",
  "via",
  "aff",
  "fp_ref",
  "tag",
  "aff_id",
  "offer_id",
  "url_id",
  "click_id",
  "cjdata",
  "aid",
  "clickid",
  "irgwc",
  "afsrc",
  "fpr",
  "isc",
  "invite_code",
  "ps_partner_key",
  "ps_xid",
  "pscd",
  "gsxid",
  "gspk",
  "gspartnerkey",
  "utm_creator",
] as const;

const YOUTUBE_ROOT_DOMAINS = new Set(["youtube.com", "youtu.be"]);

const HEAD_FALLBACK_STATUSES = new Set([400, 403, 404, 405, 406, 500, 501]);

const BROWSER_GET_HEADERS = {
  "User-Agent": BROWSER_USER_AGENT,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Upgrade-Insecure-Requests": "1",
};

function isAffiliateRouterHost(hostname: string): boolean {
  const root = getRegistrableDomain(hostname);
  const norm = normalizeDomain(hostname);
  return AFFILIATE_ROUTER_DOMAINS.has(root) || AFFILIATE_ROUTER_DOMAINS.has(norm);
}

function isOfficialAffiliateTrackingHop(url: URL): boolean {
  const root = getRegistrableDomain(url.hostname);
  const norm = normalizeDomain(url.hostname);
  if (
    AFFILIATE_TRACKING_DOMAINS.has(root) ||
    AFFILIATE_TRACKING_DOMAINS.has(norm)
  ) {
    return true;
  }

  const paramsLower = new Map<string, string>();
  for (const [k, v] of url.searchParams.entries()) {
    paramsLower.set(k.toLowerCase(), v.toLowerCase());
  }

  if (AFFILIATE_TRACKING_PARAMS.some((p) => paramsLower.has(p))) {
    return true;
  }

  // Partner/affiliate marker values (e.g. utm_category=af, utm_medium=partnerz, affiliates_partnerstack)
  if (
    paramsLower.get("utm_category") === "af" ||
    paramsLower.get("utm_medium") === "partnerz" ||
    paramsLower.get("utm_source") === "affiliates_partnerstack"
  ) {
    return true;
  }

  // Intentional tracked campaign/community redirects carrying both utm_source and utm_campaign
  if (paramsLower.has("utm_source") && paramsLower.has("utm_campaign")) {
    return true;
  }

  return false;
}

function isBrandedRedirectSubdomain(hostname: string, rootDomain: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === rootDomain || !lower.endsWith(`.${rootDomain}`)) return false;
  const sub = lower.slice(0, -(rootDomain.length + 1));
  return BRANDED_REDIRECT_PREFIXES.has(sub);
}

function isDedicatedCampaignSubdomain(hostname: string, rootDomain: string): boolean {
  const lower = hostname.toLowerCase();
  return lower !== rootDomain && lower !== `www.${rootDomain}`;
}

function hasCampaignTrackingParams(url: URL): boolean {
  for (const key of url.searchParams.keys()) {
    if (CAMPAIGN_PARAM_KEYS.has(key.toLowerCase())) {
      return true;
    }
  }
  return false;
}

export function detectRedirectChange(
  initialUrl: string,
  finalUrl: string,
  previousFinalUrl?: string | null
): {
  changed: boolean;
  reason: string | null;
  isShortener: boolean;
  shortenerLabel: string | null;
} {
  let start: URL;
  let end: URL;
  try {
    start = new URL(initialUrl);
    end = new URL(finalUrl);
  } catch {
    return {
      changed: false,
      reason: null,
      isShortener: false,
      shortenerLabel: null,
    };
  }

  const startRoot = getRegistrableDomain(start.hostname);
  const endRoot = getRegistrableDomain(end.hostname);

  // Branded short-links resolving to YouTube videos/channels are intentional non-issues
  if (YOUTUBE_ROOT_DOMAINS.has(endRoot)) {
    return {
      changed: false,
      reason: null,
      isShortener: true,
      shortenerLabel: "YouTube redirect",
    };
  }

  const shortener = isKnownShortenerHost(start.hostname);
  const shortenerLabel = shortener ? `Shortener → ${endRoot}` : null;

  const routerStart = isAffiliateRouterHost(start.hostname);
  if (shortener || routerStart || isOfficialAffiliateTrackingHop(end)) {
    if (previousFinalUrl) {
      try {
        const prevRoot = getRegistrableDomain(
          new URL(previousFinalUrl).hostname
        );
        if (prevRoot !== endRoot) {
          return {
            changed: true,
            reason: `${shortener ? "Shortener" : "Affiliate"} destination changed (${prevRoot} -> ${endRoot})`,
            isShortener: shortener,
            shortenerLabel,
          };
        }
      } catch {
        // ignore invalid previousFinalUrl
      }
    }
    return {
      changed: false,
      reason: null,
      isShortener: shortener,
      shortenerLabel,
    };
  }

  if (startRoot !== endRoot) {
    return {
      changed: true,
      reason: `Redirected across domains (${startRoot} -> ${endRoot})`,
      isShortener: false,
      shortenerLabel: null,
    };
  }

  const startPath = start.pathname.replace(/\/+$/, "") || "/";
  const endPath = end.pathname.replace(/\/+$/, "") || "/";
  if (startPath !== "/" && endPath === "/") {
    const startHost = start.hostname.toLowerCase();
    const endHost = end.hostname.toLowerCase();

    const isIntentionalBrandedCampaign =
      isBrandedRedirectSubdomain(startHost, startRoot) &&
      (isDedicatedCampaignSubdomain(endHost, endRoot) ||
        hasCampaignTrackingParams(end));

    if (isIntentionalBrandedCampaign) {
      if (previousFinalUrl) {
        try {
          const prevUrl = new URL(previousFinalUrl);
          if (
            prevUrl.hostname.toLowerCase() !== endHost ||
            (prevUrl.pathname.replace(/\/+$/, "") || "/") !== endPath
          ) {
            return {
              changed: true,
              reason: `Branded redirect destination changed (${prevUrl.hostname} -> ${endHost})`,
              isShortener: false,
              shortenerLabel: null,
            };
          }
        } catch {
          // ignore invalid previousFinalUrl
        }
      }

      return {
        changed: false,
        reason: null,
        isShortener: false,
        shortenerLabel: null,
      };
    }

    return {
      changed: true,
      reason: `Deep path (${startPath}) collapsed to homepage "/"`,
      isShortener: false,
      shortenerLabel: null,
    };
  }

  return {
    changed: false,
    reason: null,
    isShortener: false,
    shortenerLabel: null,
  };
}

export function extractVisibleTextForSoft404(html: string): string {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const titleText = titleMatch?.[1] ?? "";

  const bodySource = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?(?:<\/script>|$)/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?(?:<\/style>|$)/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?(?:<\/noscript>|$)/gi, " ")
    .replace(/<template\b[^>]*>[\s\S]*?(?:<\/template>|$)/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?(?:<\/svg>|$)/gi, " ")
    .replace(/<[^>]+>/g, " ");

  return `${titleText} ${bodySource}`.replace(/\s+/g, " ").trim();
}

export function detectSoft404(html: string): string | null {
  const visibleText = extractVisibleTextForSoft404(html);
  for (const pattern of SOFT_404_PATTERNS) {
    if (pattern.test(visibleText)) {
      return `Soft-404 cue matched: ${pattern.source}`;
    }
  }
  return null;
}

function isCloudflareChallenge(html: string, headers: Headers): boolean {
  const cfMitigated = headers.get("cf-mitigated");
  if (cfMitigated && cfMitigated.toLowerCase() === "challenge") {
    return true;
  }
  return CLOUDFLARE_MARKERS.some((rx) => rx.test(html));
}

function isAmbiguousJsShell(html: string): boolean {
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (
    stripped.length < 80 &&
    (/id=["'](?:root|app|__next)["']/i.test(html) ||
      /enable javascript/i.test(html))
  ) {
    return true;
  }
  return false;
}

async function readUpToBytes(
  response: Response,
  maxBytes = MAX_HTML_BYTES
): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - total;
      const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
      chunks.push(slice);
      total += slice.byteLength;
      if (total >= maxBytes) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  return new TextDecoder("utf-8", { fatal: false }).decode(
    Buffer.concat(chunks)
  );
}

export function formatNetworkError(err: unknown): {
  code: string | null;
  reason: string;
} {
  if (!(err instanceof Error)) {
    return { code: null, reason: "Network request failed" };
  }

  let cur: unknown = err;
  let code: string | null = null;
  const messages: string[] = [];

  for (let depth = 0; depth < 3 && cur && typeof cur === "object"; depth++) {
    const obj = cur as { code?: unknown; message?: unknown; cause?: unknown };
    if (!code && typeof obj.code === "string" && obj.code.trim()) {
      code = obj.code.trim();
    }
    if (typeof obj.message === "string" && obj.message.trim()) {
      messages.push(obj.message.trim());
    }
    cur = obj.cause;
  }

  const detail =
    messages.find((m) => m.toLowerCase() !== "fetch failed") ??
    messages[0] ??
    "Request failed";

  if (code) {
    return { code, reason: `Network error (${code}): ${detail}` };
  }
  return { code: null, reason: `Network error: ${detail}` };
}

export function isHttp2StreamError(err: unknown): boolean {
  const { code, reason } = formatNetworkError(err);
  const upperCode = code?.toUpperCase() ?? "";
  const msg = reason.toLowerCase();
  return (
    upperCode === "ERR_HTTP2_STREAM_ERROR" ||
    upperCode === "NGHTTP2_PROTOCOL_ERROR" ||
    msg.includes("err_http2_stream_error") ||
    msg.includes("nghttp2_protocol_error") ||
    msg.includes("http/2")
  );
}

function fetchViaHttp1(
  targetUrl: string,
  method: "HEAD" | "GET",
  headers: Record<string, string>,
  timeoutMs: number
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const transport = parsed.protocol === "https:" ? https : http;

    const req = transport.request(
      parsed,
      {
        method,
        headers,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let totalBytes = 0;

        res.on("data", (chunk: Buffer) => {
          if (method === "HEAD") return;
          if (totalBytes < MAX_HTML_BYTES) {
            const remaining = MAX_HTML_BYTES - totalBytes;
            chunks.push(
              chunk.byteLength > remaining ? chunk.subarray(0, remaining) : chunk
            );
            totalBytes += chunk.byteLength;
            if (totalBytes >= MAX_HTML_BYTES) {
              res.destroy();
            }
          }
        });

        const finalize = () => {
          const responseHeaders = new Headers();
          for (const [k, v] of Object.entries(res.headers)) {
            if (typeof v === "string") {
              responseHeaders.set(k, v);
            } else if (Array.isArray(v)) {
              responseHeaders.set(k, v.join(", "));
            }
          }
          const body =
            method === "HEAD" ? null : Buffer.concat(chunks);
          resolve(
            new Response(body, {
              status: res.statusCode ?? 200,
              headers: responseHeaders,
            })
          );
        };

        res.on("end", finalize);
        res.on("close", finalize);
        res.on("error", reject);
      }
    );

    req.on("timeout", () => {
      req.destroy(
        Object.assign(new Error("HTTP/1.1 request timed out"), {
          code: "ETIMEDOUT",
        })
      );
    });
    req.on("error", reject);
    req.end();
  });
}

function isNxdomainError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const { code, reason } = formatNetworkError(err);
  const upperCode = code?.toUpperCase();
  const msg = reason.toLowerCase();
  return (
    upperCode === "ENOTFOUND" ||
    upperCode === "EAI_AGAIN" ||
    msg.includes("enotfound") ||
    msg.includes("eai_again") ||
    msg.includes("dns resolution failed")
  );
}

function buildWwwRetryUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.toLowerCase().startsWith("www.")) {
      return null;
    }
    parsed.hostname = `www.${parsed.hostname}`;
    return parsed.toString();
  } catch {
    return null;
  }
}

function buildFailResult(
  previousFailStreak: number,
  httpStatus: number | null,
  finalUrl: string | null,
  redirectChain: RedirectHop[],
  originalParams: string[],
  reason: string
): LinkCheckResult {
  const nextStreak = previousFailStreak + 1;
  const confirmed = nextStreak >= 2;
  return {
    status: confirmed ? "confirmed_broken" : "suspect_fail",
    httpStatus,
    finalUrl,
    redirectChain,
    originalParams,
    droppedParams: [],
    failStreak: nextStreak,
    statusReason: reason,
    nextRecheckAt: confirmed
      ? null
      : new Date(Date.now() + RETRY_DELAY_MS).toISOString(),
  };
}

async function checkDiscordInvite(
  url: URL,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<{ ok: boolean; reason?: string }> {
  const parts = url.pathname.split("/").filter(Boolean);
  const code =
    url.hostname.toLowerCase().endsWith("discord.gg")
      ? parts[0]
      : parts[0]?.toLowerCase() === "invite"
        ? parts[1]
        : undefined;

  if (!code) return { ok: true };

  try {
    const res = await fetchImpl(
      `https://discord.com/api/v10/invites/${encodeURIComponent(code)}`,
      {
        method: "GET",
        redirect: "manual",
        headers: { "User-Agent": BROWSER_USER_AGENT },
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      }
    );
    if (res.status === 404 || res.status === 410) {
      return { ok: false, reason: "Discord invite expired or invalid" };
    }
    return { ok: true };
  } catch {
    return { ok: true };
  }
}

async function fetchGetWithHttp1Fallback(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<Response> {
  try {
    return await fetchImpl(url, {
      method: "GET",
      redirect: "manual",
      headers: BROWSER_GET_HEADERS,
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (err) {
    if (isHttp2StreamError(err)) {
      return fetchViaHttp1(url, "GET", BROWSER_GET_HEADERS, timeoutMs);
    }
    throw err;
  }
}

export async function checkSingleLink(
  input: LinkCheckInput,
  options?: CheckBatchOptions
): Promise<LinkCheckResult> {
  const maxHops = options?.maxHops ?? 7;
  const timeoutMs = options?.timeoutMs ?? 12_000;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const previousFailStreak = input.previousFailStreak ?? 0;

  if (input.hasFormatTypo) {
    return {
      status: "format_typo",
      httpStatus: null,
      finalUrl: null,
      redirectChain: [],
      originalParams: [],
      droppedParams: [],
      failStreak: 0,
      statusReason: input.typoReason ?? "Malformed URL in video description",
      nextRecheckAt: null,
    };
  }

  let currentUrl = input.url;
  const redirectChain: RedirectHop[] = [];
  let finalResponse: Response | null = null;
  let finalMethod: "HEAD" | "GET" = "HEAD";

  for (let hop = 0; hop <= maxHops; hop++) {
    try {
      await validateUrlForFetch(currentUrl, options?.dnsLookup);
    } catch (err) {
      if (err instanceof SsrfBlockedError) {
        if (isNxdomainError(err)) {
          const wwwCandidate = buildWwwRetryUrl(currentUrl);
          if (wwwCandidate) {
            try {
              await validateUrlForFetch(wwwCandidate, options?.dnsLookup);
              currentUrl = wwwCandidate;
            } catch (wwwErr) {
              if (wwwErr instanceof SsrfBlockedError && !isNxdomainError(wwwErr)) {
                return {
                  status: "needs_manual_check",
                  httpStatus: null,
                  finalUrl: wwwCandidate,
                  redirectChain,
                  originalParams: [],
                  droppedParams: [],
                  failStreak: 0,
                  statusReason: wwwErr.message,
                  nextRecheckAt: null,
                };
              }
              return buildFailResult(
                previousFailStreak,
                null,
                currentUrl,
                redirectChain,
                [],
                err.message
              );
            }
          } else {
            return buildFailResult(
              previousFailStreak,
              null,
              currentUrl,
              redirectChain,
              [],
              err.message
            );
          }
        } else {
          return {
            status: "needs_manual_check",
            httpStatus: null,
            finalUrl: currentUrl,
            redirectChain,
            originalParams: [],
            droppedParams: [],
            failStreak: 0,
            statusReason: err.message,
            nextRecheckAt: null,
          };
        }
      } else {
        throw err;
      }
    }

    let res: Response;
    try {
      finalMethod = "HEAD";
      try {
        res = await fetchImpl(currentUrl, {
          method: "HEAD",
          redirect: "manual",
          headers: { "User-Agent": BROWSER_USER_AGENT },
          signal: AbortSignal.timeout(timeoutMs),
          cache: "no-store",
        });
      } catch (headErr) {
        if (isNxdomainError(headErr)) {
          throw headErr;
        }
        // Fallback to GET if HEAD fails with a network/connection error
        finalMethod = "GET";
        res = await fetchGetWithHttp1Fallback(currentUrl, fetchImpl, timeoutMs);
      }

      if (HEAD_FALLBACK_STATUSES.has(res.status)) {
        finalMethod = "GET";
        res = await fetchGetWithHttp1Fallback(currentUrl, fetchImpl, timeoutMs);
      }
    } catch (err) {
      if (isNxdomainError(err)) {
        return buildFailResult(
          previousFailStreak,
          null,
          currentUrl,
          redirectChain,
          [],
          "DNS NXDOMAIN — domain could not be resolved"
        );
      }
      const { reason } = formatNetworkError(err);
      return {
        status: "needs_manual_check",
        httpStatus: null,
        finalUrl: currentUrl,
        redirectChain,
        originalParams: [],
        droppedParams: [],
        failStreak: 0,
        statusReason: reason,
        nextRecheckAt: null,
      };
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      redirectChain.push({ url: currentUrl, status: res.status });
      if (!location) {
        finalResponse = res;
        break;
      }
      if (hop === maxHops) {
        return {
          status: "needs_manual_check",
          httpStatus: res.status,
          finalUrl: currentUrl,
          redirectChain,
          originalParams: [],
          droppedParams: [],
          failStreak: 0,
          statusReason: `Exceeded max redirect hops (${maxHops})`,
          nextRecheckAt: null,
        };
      }
      try {
        currentUrl = new URL(location, currentUrl).toString();
      } catch {
        return buildFailResult(
          previousFailStreak,
          res.status,
          currentUrl,
          redirectChain,
          [],
          `Invalid redirect Location header: ${location}`
        );
      }
      continue;
    }

    finalResponse = res;
    break;
  }

  if (!finalResponse) {
    return {
      status: "needs_manual_check",
      httpStatus: null,
      finalUrl: currentUrl,
      redirectChain,
      originalParams: [],
      droppedParams: [],
      failStreak: 0,
      statusReason: "No final HTTP response received",
      nextRecheckAt: null,
    };
  }

  const httpStatus = finalResponse.status;
  const { originalParams, droppedParams } = detectParamStripping(
    input.url,
    currentUrl
  );

  // Affiliate-network routers often reject automated server requests without a dead-campaign page
  let currentHost = "";
  try {
    currentHost = new URL(currentUrl).hostname;
  } catch {
    currentHost = "";
  }
  const isRouterHost = currentHost ? isAffiliateRouterHost(currentHost) : false;

  if (
    isRouterHost &&
    [400, 403, 404, 405, 406, 429, 500, 503].includes(httpStatus)
  ) {
    const bodyText = await readUpToBytes(finalResponse, MAX_HTML_BYTES).catch(
      () => ""
    );
    const soft404Cue = detectSoft404(bodyText);
    if (soft404Cue) {
      return {
        status: "soft_404",
        httpStatus,
        finalUrl: currentUrl,
        redirectChain,
        originalParams,
        droppedParams,
        failStreak: 0,
        statusReason: soft404Cue,
        nextRecheckAt: null,
      };
    }
    return {
      status: "needs_manual_check",
      httpStatus,
      finalUrl: currentUrl,
      redirectChain,
      originalParams,
      droppedParams,
      failStreak: 0,
      statusReason: `Affiliate router (${getRegistrableDomain(currentHost)}) returned HTTP ${httpStatus} — verify manually`,
      nextRecheckAt: null,
    };
  }

  // Hard 404/410 -> 2-stage retry
  if (httpStatus === 404 || httpStatus === 410) {
    return buildFailResult(
      previousFailStreak,
      httpStatus,
      currentUrl,
      redirectChain,
      originalParams,
      `HTTP ${httpStatus} returned`
    );
  }

  // Bot-protected / rate-limited / temporary unavailable -> never mark broken
  if ([403, 429, 503].includes(httpStatus)) {
    return {
      status: "needs_manual_check",
      httpStatus,
      finalUrl: currentUrl,
      redirectChain,
      originalParams,
      droppedParams,
      failStreak: 0,
      statusReason: `HTTP ${httpStatus} (anti-bot or rate limit)`,
      nextRecheckAt: null,
    };
  }

  // Special rot: deprecated goo.gl
  if (input.linkCategory === "googl") {
    return {
      status: "special_rot",
      httpStatus,
      finalUrl: currentUrl,
      redirectChain,
      originalParams,
      droppedParams,
      failStreak: 0,
      statusReason: "Deprecated goo.gl dynamic link",
      nextRecheckAt: null,
    };
  }

  // Special rot: Drive/Notion login or access-wall redirect
  if (input.linkCategory === "drive_notion") {
    try {
      const finalHost = new URL(currentUrl).hostname.toLowerCase();
      if (finalHost === "accounts.google.com") {
        return {
          status: "special_rot",
          httpStatus,
          finalUrl: currentUrl,
          redirectChain,
          originalParams,
          droppedParams,
          failStreak: 0,
          statusReason: "Google Drive/Docs requires sign-in (restricted access)",
          nextRecheckAt: null,
        };
      }
    } catch {
      // ignore URL parse error
    }
  }

  // Special rot: Discord invite API check
  if (input.linkCategory === "discord") {
    try {
      const discordRes = await checkDiscordInvite(
        new URL(input.url),
        fetchImpl,
        timeoutMs
      );
      if (!discordRes.ok) {
        return {
          status: "special_rot",
          httpStatus,
          finalUrl: currentUrl,
          redirectChain,
          originalParams,
          droppedParams,
          failStreak: 0,
          statusReason: discordRes.reason ?? "Discord invite expired",
          nextRecheckAt: null,
        };
      }
    } catch {
      // fallback to HTML check below
    }
  }

  // Inspect HTML body (first ~30KB) on 200 OK for Soft-404, Cloudflare, or Special Rot
  if (httpStatus >= 200 && httpStatus < 300) {
    const contentType = finalResponse.headers.get("content-type") ?? "";
    const shouldInspectHtml =
      contentType.includes("text/html") ||
      input.linkCategory === "drive_notion" ||
      input.linkCategory === "discord";

    if (shouldInspectHtml) {
      let htmlResponse = finalResponse;
      if (finalMethod === "HEAD") {
        try {
          await validateUrlForFetch(currentUrl, options?.dnsLookup);
          htmlResponse = await fetchGetWithHttp1Fallback(
            currentUrl,
            fetchImpl,
            timeoutMs
          );
        } catch {
          htmlResponse = finalResponse;
        }
      }

      const html = await readUpToBytes(htmlResponse, MAX_HTML_BYTES);

      if (isCloudflareChallenge(html, htmlResponse.headers)) {
        return {
          status: "needs_manual_check",
          httpStatus,
          finalUrl: currentUrl,
          redirectChain,
          originalParams,
          droppedParams,
          failStreak: 0,
          statusReason: "Cloudflare challenge detected",
          nextRecheckAt: null,
        };
      }

      if (
        input.linkCategory === "drive_notion" &&
        (/request access/i.test(html) || /you need access/i.test(html))
      ) {
        return {
          status: "special_rot",
          httpStatus,
          finalUrl: currentUrl,
          redirectChain,
          originalParams,
          droppedParams,
          failStreak: 0,
          statusReason: "Drive/Notion page requires access permission",
          nextRecheckAt: null,
        };
      }

      if (
        input.linkCategory === "discord" &&
        (/invite invalid/i.test(html) ||
          /this invite may be expired/i.test(html) ||
          /unable to accept invite/i.test(html))
      ) {
        return {
          status: "special_rot",
          httpStatus,
          finalUrl: currentUrl,
          redirectChain,
          originalParams,
          droppedParams,
          failStreak: 0,
          statusReason: "Discord invite expired or invalid",
          nextRecheckAt: null,
        };
      }

      const soft404Reason = detectSoft404(html);
      if (soft404Reason) {
        return {
          status: "soft_404",
          httpStatus,
          finalUrl: currentUrl,
          redirectChain,
          originalParams,
          droppedParams,
          failStreak: 0,
          statusReason: soft404Reason,
          nextRecheckAt: null,
        };
      }

      if (isAmbiguousJsShell(html)) {
        return {
          status: "needs_manual_check",
          httpStatus,
          finalUrl: currentUrl,
          redirectChain,
          originalParams,
          droppedParams,
          failStreak: 0,
          statusReason: "JS-rendered response — verify manually",
          nextRecheckAt: null,
        };
      }
    }
  }

  // Affiliate parameter stripping check
  if (droppedParams.length > 0) {
    return {
      status: "param_dropped",
      httpStatus,
      finalUrl: currentUrl,
      redirectChain,
      originalParams,
      droppedParams,
      failStreak: 0,
      statusReason: `Verify — may use session cookie (dropped: ${droppedParams.join(", ")})`,
      nextRecheckAt: null,
    };
  }

  // Redirect domain change or deep-path collapse check
  const redirectChange = detectRedirectChange(
    input.url,
    currentUrl,
    input.previousFinalUrl
  );
  if (redirectChange.changed) {
    return {
      status: "redirect_changed",
      httpStatus,
      finalUrl: currentUrl,
      redirectChain,
      originalParams,
      droppedParams,
      failStreak: 0,
      statusReason: redirectChange.reason,
      nextRecheckAt: null,
      isShortener: redirectChange.isShortener,
      shortenerLabel: redirectChange.shortenerLabel,
    };
  }

  return {
    status: "healthy",
    httpStatus,
    finalUrl: currentUrl,
    redirectChain,
    originalParams,
    droppedParams,
    failStreak: 0,
    statusReason: redirectChange.shortenerLabel,
    nextRecheckAt: null,
    isShortener: redirectChange.isShortener,
    shortenerLabel: redirectChange.shortenerLabel,
  };
}

/**
 * Check a batch of links with bounded global concurrency, per-domain serialization
 * (concurrency 1 per host), politeness delay, and a per-domain circuit breaker.
 */
export async function checkLinksBatch(
  inputs: LinkCheckInput[],
  options?: CheckBatchOptions
): Promise<LinkCheckResult[]> {
  const concurrency = Math.max(1, options?.concurrency ?? 5);
  const perDomainDelayMs = options?.perDomainDelayMs ?? 700;
  const results: LinkCheckResult[] = new Array(inputs.length);

  const domainQueue = new Map<string, Promise<void>>();
  const lastDomainHit = new Map<string, number>();
  const domainNetworkFailCount = new Map<string, number>();
  const domainCircuitOpenReason = new Map<string, string>();

  let nextIndex = 0;

  async function runSerializedForDomain(
    domain: string,
    fn: () => Promise<void>
  ): Promise<void> {
    const prev = domainQueue.get(domain) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    domainQueue.set(domain, next);
    await next;
  }

  async function worker() {
    while (true) {
      const idx = nextIndex++;
      if (idx >= inputs.length) break;
      const item = inputs[idx]!;

      let domain = "unknown";
      try {
        domain = normalizeDomain(new URL(item.url).hostname);
      } catch {
        domain = "unknown";
      }

      await runSerializedForDomain(domain, async () => {
        const openReason = domainCircuitOpenReason.get(domain);
        if (openReason) {
          results[idx] = {
            status: "needs_manual_check",
            httpStatus: null,
            finalUrl: item.url,
            redirectChain: [],
            originalParams: [],
            droppedParams: [],
            failStreak: 0,
            statusReason: openReason,
            nextRecheckAt: null,
          };
          return;
        }

        if (perDomainDelayMs > 0) {
          const last = lastDomainHit.get(domain) ?? 0;
          const elapsed = Date.now() - last;
          if (elapsed < perDomainDelayMs) {
            await new Promise((r) => setTimeout(r, perDomainDelayMs - elapsed));
          }
          lastDomainHit.set(domain, Date.now());
        }

        const res = await checkSingleLink(item, options);
        results[idx] = res;

        const isNetworkError =
          res.status === "needs_manual_check" &&
          res.httpStatus === null &&
          (res.statusReason?.startsWith("Network error") ?? false);

        if (isNetworkError) {
          const count = (domainNetworkFailCount.get(domain) ?? 0) + 1;
          domainNetworkFailCount.set(domain, count);
          if (count >= 2) {
            domainCircuitOpenReason.set(
              domain,
              `Skipped remaining checks on ${domain} after repeated connection failures (${res.statusReason})`
            );
          }
        } else {
          domainNetworkFailCount.set(domain, 0);
        }
      });
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, inputs.length) }, () => worker())
  );

  return results;
}
