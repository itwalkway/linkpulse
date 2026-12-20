import { getDomain, parse as parseTld } from "tldts";

export type LinkCategory =
  | "affiliate_tool"
  | "discord"
  | "drive_notion"
  | "googl"
  | "resource"
  | "social"
  | "other";

export interface ExtractedLink {
  rawUrl: string;
  normalizedUrl: string;
  vendorDomain: string;
  linkCategory: LinkCategory;
  isMonitored: boolean;
  lineNumber: number;
  lineSnippet: string;
  originalParams: string[];
  hasFormatTypo: boolean;
  typoReason: string | null;
}

const SOCIAL_DOMAINS = new Set([
  "youtube.com",
  "youtu.be",
  "twitter.com",
  "x.com",
  "instagram.com",
  "facebook.com",
  "fb.com",
  "tiktok.com",
  "linkedin.com",
  "threads.net",
  "twitch.tv",
  "bsky.app",
]);

const DRIVE_NOTION_DOMAINS = new Set([
  "drive.google.com",
  "docs.google.com",
  "notion.so",
  "notion.site",
]);

const AFFILIATE_PARAM_KEYS = new Set([
  "ref",
  "via",
  "aff",
  "fp_ref",
  "fpr",
  "tag",
  "partner",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_creator",
  "promo",
  "coupon",
  "cjdata",
  "aid",
  "clickid",
  "irgwc",
  "afsrc",
  "aff_id",
  "offer_id",
  "invite_code",
  "ps_partner_key",
  "ps_xid",
  "pscd",
  "gsxid",
  "gspk",
  "gspartnerkey",
  "isc",
]);

const AFFILIATE_DOMAINS = new Set([
  "amzn.to",
  "geni.us",
  "bit.ly",
  "s.gy",
  "shrsl.com",
  "prf.hn",
  "sjv.io",
  "pxf.io",
  "partnerstack.com",
  "partnerlinks.io",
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

const BARE_NO_PATH_TLDS = new Set([
  "com",
  "org",
  "net",
  "edu",
  "gov",
  "io",
  "ai",
  "co",
  "tech",
  "dev",
  "gg",
  "so",
  "be",
  "ly",
  "me",
  "us",
  "uk",
  "ca",
  "de",
  "fr",
  "au",
  "co.uk",
  "com.au",
]);

// Matches standard http(s) URLs as well as common protocol typos like htps://, htp://, ttps://
const URL_TOKEN_REGEX =
  /(?:https?|htps|htp|ttps):\/\/[^\s<>"{}|\\^`[\]]+|(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:\/[^\s<>"{}|\\^`[\]]*)?/gi;

const MALFORMED_SCHEME_REGEX = /^(htps|htp|ttps):\/\//i;
const JOINED_URL_REGEX = /(https?:\/\/)/gi;

function buildLineSnippet(line: string, maxLen = 120): string {
  const compact = line.trim().replace(/\s+/g, " ");
  if (compact.length <= maxLen) return compact;
  return `${compact.slice(0, maxLen - 3)}...`;
}

function stripTrailingPunctuation(token: string): {
  cleaned: string;
  strippedTrailing: string;
} {
  let cleaned = token;
  let stripped = "";

  // Strip common sentence-ending punctuation
  while (cleaned.length > 0) {
    const last = cleaned[cleaned.length - 1]!;
    if ([".", ",", ";", ":", "!", "?", "'", '"'].includes(last)) {
      stripped = last + stripped;
      cleaned = cleaned.slice(0, -1);
      continue;
    }
    if (last === ")") {
      const openCount = (cleaned.match(/\(/g) ?? []).length;
      const closeCount = (cleaned.match(/\)/g) ?? []).length;
      if (closeCount > openCount) {
        stripped = last + stripped;
        cleaned = cleaned.slice(0, -1);
        continue;
      }
    }
    break;
  }

  return { cleaned, strippedTrailing: stripped };
}

function getRootDomain(hostname: string): string {
  const lower = hostname.toLowerCase();
  return getDomain(lower) ?? lower.replace(/^www\./, "");
}

export function normalizeUrl(rawUrl: string): {
  normalizedUrl: string;
  vendorDomain: string;
  originalParams: string[];
} | null {
  const withScheme = /^https?:\/\//i.test(rawUrl)
    ? rawUrl
    : `https://${rawUrl}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  const exactHost = parsed.hostname.toLowerCase();
  if (!exactHost || !exactHost.includes(".")) {
    return null;
  }
  const vendorDomain = exactHost.replace(/^www\./, "");

  // Sort query params deterministically for grouping
  const paramEntries = Array.from(parsed.searchParams.entries()).sort((a, b) =>
    a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])
  );
  const originalParams = Array.from(
    new Set(paramEntries.map(([k]) => k.toLowerCase()))
  );

  const normalized = new URL(`${parsed.protocol}//${exactHost}`);
  if (
    parsed.port &&
    !(
      (parsed.protocol === "http:" && parsed.port === "80") ||
      (parsed.protocol === "https:" && parsed.port === "443")
    )
  ) {
    normalized.port = parsed.port;
  }
  normalized.pathname =
    parsed.pathname === "/" ? "/" : parsed.pathname.replace(/\/+$/, "");

  for (const [k, v] of paramEntries) {
    normalized.searchParams.append(k, v);
  }

  const result = normalized.toString();
  // Remove trailing slash for root-only URLs to keep grouping clean
  const finalNormalized =
    normalized.pathname === "/" && !normalized.search
      ? result.replace(/\/$/, "")
      : result;

  return {
    normalizedUrl: finalNormalized,
    vendorDomain,
    originalParams,
  };
}

export function categorizeLink(
  vendorDomain: string,
  pathname: string,
  originalParams: string[]
): { linkCategory: LinkCategory; isMonitored: boolean } {
  if (SOCIAL_DOMAINS.has(vendorDomain)) {
    return { linkCategory: "social", isMonitored: false };
  }

  if (
    vendorDomain === "discord.gg" ||
    ((vendorDomain === "discord.com" || vendorDomain === "discordapp.com") &&
      pathname.toLowerCase().startsWith("/invite"))
  ) {
    return { linkCategory: "discord", isMonitored: true };
  }

  if (DRIVE_NOTION_DOMAINS.has(vendorDomain)) {
    return { linkCategory: "drive_notion", isMonitored: true };
  }

  if (vendorDomain === "goo.gl") {
    return { linkCategory: "googl", isMonitored: true };
  }

  const rootDomain = getRootDomain(vendorDomain);
  const hasAffiliateParam = originalParams.some((p) =>
    AFFILIATE_PARAM_KEYS.has(p)
  );
  if (
    hasAffiliateParam ||
    AFFILIATE_DOMAINS.has(vendorDomain) ||
    AFFILIATE_DOMAINS.has(rootDomain)
  ) {
    return { linkCategory: "affiliate_tool", isMonitored: true };
  }

  return { linkCategory: "resource", isMonitored: true };
}

function splitJoinedUrls(token: string): {
  parts: string[];
  wasJoined: boolean;
} {
  const matches = Array.from(token.matchAll(JOINED_URL_REGEX));
  if (matches.length <= 1) {
    return { parts: [token], wasJoined: false };
  }

  const parts: string[] = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i]!.index ?? 0;
    const end =
      i + 1 < matches.length ? (matches[i + 1]!.index ?? token.length) : token.length;
    const slice = token.slice(start, end);
    if (slice) parts.push(slice);
  }
  return { parts, wasJoined: true };
}

/**
 * Extract, normalize, categorize, and typo-check all URLs in a video description.
 */
export function extractLinksFromDescription(
  description: string
): ExtractedLink[] {
  if (!description) return [];

  const results: ExtractedLink[] = [];
  const lines = description.split(/\r?\n/);

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx]!;
    const lineNumber = idx + 1;
    const lineSnippet = buildLineSnippet(line);

    const rawMatches = line.match(URL_TOKEN_REGEX) ?? [];

    for (const rawToken of rawMatches) {
      // Skip bare email-like tokens such as user@domain.com
      const tokenIndex = line.indexOf(rawToken);
      if (tokenIndex > 0 && line[tokenIndex - 1] === "@") {
        continue;
      }

      const { parts, wasJoined } = splitJoinedUrls(rawToken);

      for (const part of parts) {
        const { cleaned, strippedTrailing } = stripTrailingPunctuation(part);
        if (!cleaned) continue;

        let hasFormatTypo = false;
        let typoReason: string | null = null;
        let candidateForNorm = cleaned;

        if (MALFORMED_SCHEME_REGEX.test(cleaned)) {
          hasFormatTypo = true;
          typoReason = `Malformed protocol in "${cleaned}"`;
          candidateForNorm = cleaned.replace(
            MALFORMED_SCHEME_REGEX,
            "https://"
          );
        } else if (wasJoined) {
          hasFormatTypo = true;
          typoReason = "Missing space between joined URLs";
        } else if (
          strippedTrailing === ")." ||
          strippedTrailing === "," ||
          strippedTrailing === ")"
        ) {
          // Flag trailing punctuation attached directly to URL if unbalanced
          const lineHasOpeningParen = line.includes("(");
          if (strippedTrailing.includes(")") && !lineHasOpeningParen) {
            hasFormatTypo = true;
            typoReason = `Unexpected trailing "${strippedTrailing}" on URL`;
          }
        }

        // Skip bare filename-like or prose-join matches without scheme (e.g. "Spark.This", "BeamNG.drive", "Next.js", "README.md")
        const hasExplicitScheme =
          /^https?:\/\//i.test(cleaned) || MALFORMED_SCHEME_REGEX.test(cleaned);
        if (!hasExplicitScheme && !/^www\./i.test(cleaned)) {
          const hasPathOrQuery =
            cleaned.includes("/") ||
            cleaned.includes(":") ||
            cleaned.includes("?");

          // Reject capitalized sentence joins like "Spark.This" when there is no path, port, or query
          if (
            !hasPathOrQuery &&
            /^[A-Z][a-zA-Z0-9]*\.[A-Z][a-zA-Z0-9]*$/.test(cleaned)
          ) {
            continue;
          }

          const hostPart = cleaned.split("/")[0]?.split("?")[0]?.split(":")[0] ?? "";
          const tldInfo = parseTld(hostPart);
          if (!tldInfo.isIcann) {
            continue;
          }

          // For bare tokens with no scheme, no www., and no path/query, require a standard web TLD
          if (!hasPathOrQuery) {
            const suffix = tldInfo.publicSuffix?.toLowerCase() ?? "";
            if (!BARE_NO_PATH_TLDS.has(suffix)) {
              continue;
            }
          }
        }

        const norm = normalizeUrl(candidateForNorm);
        if (!norm) {
          results.push({
            rawUrl: part,
            normalizedUrl: cleaned.toLowerCase(),
            vendorDomain: "unknown",
            linkCategory: "other",
            isMonitored: true,
            lineNumber,
            lineSnippet,
            originalParams: [],
            hasFormatTypo: true,
            typoReason: typoReason ?? `Unparseable URL "${cleaned}"`,
          });
          continue;
        }

        let pathname = "/";
        try {
          pathname = new URL(norm.normalizedUrl).pathname;
        } catch {
          pathname = "/";
        }

        const { linkCategory, isMonitored } = categorizeLink(
          norm.vendorDomain,
          pathname,
          norm.originalParams
        );

        results.push({
          rawUrl: part,
          normalizedUrl: norm.normalizedUrl,
          vendorDomain: norm.vendorDomain,
          linkCategory,
          isMonitored,
          lineNumber,
          lineSnippet,
          originalParams: norm.originalParams,
          hasFormatTypo,
          typoReason,
        });
      }
    }
  }

  return results;
}
