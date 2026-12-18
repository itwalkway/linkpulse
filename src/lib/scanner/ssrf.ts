import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export class SsrfBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfBlockedError";
  }
}

export type DnsLookupFn = (
  hostname: string
) => Promise<Array<{ address: string; family: number }>>;

const defaultDnsLookup: DnsLookupFn = (hostname) =>
  lookup(hostname, { all: true, verbatim: true });

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number.parseInt(part, 10);
    if (octet < 0 || octet > 255) return null;
    num = (num << 8) | octet;
  }
  return num >>> 0;
}

function inIpv4Cidr(ipInt: number, baseIp: string, prefixLen: number): boolean {
  const baseInt = ipv4ToInt(baseIp);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isBlockedIpv4(ip: string): boolean {
  const ipInt = ipv4ToInt(ip);
  if (ipInt === null) return true;

  const blockedRanges: Array<[string, number]> = [
    ["0.0.0.0", 8], // "This" network
    ["10.0.0.0", 8], // RFC1918 private
    ["100.64.0.0", 10], // Carrier-grade NAT
    ["127.0.0.0", 8], // Loopback
    ["169.254.0.0", 16], // Link-local / cloud metadata
    ["172.16.0.0", 12], // RFC1918 private
    ["192.0.0.0", 24], // IETF protocol assignments
    ["192.0.2.0", 24], // TEST-NET-1
    ["192.168.0.0", 16], // RFC1918 private
    ["198.18.0.0", 15], // Benchmarking
    ["198.51.100.0", 24], // TEST-NET-2
    ["203.0.113.0", 24], // TEST-NET-3
    ["224.0.0.0", 4], // Multicast
    ["240.0.0.0", 4], // Reserved / broadcast
  ];

  return blockedRanges.some(([base, prefix]) => inIpv4Cidr(ipInt, base, prefix));
}

function normalizeIpv6ToBytes(ip: string): number[] | null {
  const zoneIdx = ip.indexOf("%");
  const clean = zoneIdx >= 0 ? ip.slice(0, zoneIdx) : ip;
  const lower = clean.toLowerCase();

  // Handle IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1
  const lastColon = lower.lastIndexOf(":");
  if (lastColon !== -1 && lower.slice(lastColon + 1).includes(".")) {
    const ipv4Part = lower.slice(lastColon + 1);
    const ipInt = ipv4ToInt(ipv4Part);
    if (ipInt === null) return null;
    const prefix = lower.slice(0, lastColon);
    const hi = ((ipInt >>> 16) & 0xffff).toString(16);
    const lo = (ipInt & 0xffff).toString(16);
    return normalizeIpv6ToBytes(`${prefix}:${hi}:${lo}`);
  }

  const halves = lower.split("::");
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(":").filter(Boolean) : [];
  const right =
    halves.length === 2 && halves[1] ? halves[1].split(":").filter(Boolean) : [];

  const missing = 8 - (left.length + right.length);
  if (halves.length === 1 && left.length !== 8) return null;
  if (halves.length === 2 && missing < 0) return null;

  const groups = [
    ...left,
    ...Array.from({ length: halves.length === 2 ? missing : 0 }, () => "0"),
    ...right,
  ];
  if (groups.length !== 8) return null;

  const bytes: number[] = [];
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    const val = Number.parseInt(g, 16);
    bytes.push((val >> 8) & 0xff, val & 0xff);
  }
  return bytes;
}

export function isBlockedIpv6(ip: string): boolean {
  const bytes = normalizeIpv6ToBytes(ip);
  if (!bytes || bytes.length !== 16) return true;

  const isAllZero = bytes.every((b) => b === 0);
  if (isAllZero) return true; // ::

  const isLoopback = bytes.slice(0, 15).every((b) => b === 0) && bytes[15] === 1;
  if (isLoopback) return true; // ::1

  // IPv4-mapped IPv6 (::ffff:0:0/96)
  const isV4Mapped =
    bytes.slice(0, 10).every((b) => b === 0) &&
    bytes[10] === 0xff &&
    bytes[11] === 0xff;
  if (isV4Mapped) {
    const ipv4 = `${bytes[12]}.${bytes[13]}.${bytes[14]}.${bytes[15]}`;
    return isBlockedIpv4(ipv4);
  }

  // Unique Local Addresses fc00::/7
  if ((bytes[0]! & 0xfe) === 0xfc) return true;

  // Link-local fe80::/10
  if (bytes[0] === 0xfe && (bytes[1]! & 0xc0) === 0x80) return true;

  // Multicast ff00::/8
  if (bytes[0] === 0xff) return true;

  return false;
}

export function isBlockedIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return isBlockedIpv4(ip);
  if (version === 6) return isBlockedIpv6(ip);
  return true;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/\.$/, "");
  if (!lower) return true;
  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }
  return false;
}

/**
 * Validate a URL's scheme, hostname, and resolved IP addresses against SSRF rules.
 * Must be called on the initial URL AND on every redirect Location hop.
 */
export async function validateUrlForFetch(
  rawUrl: string,
  dnsLookup: DnsLookupFn = defaultDnsLookup
): Promise<{ url: URL; resolvedAddresses: string[] }> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new SsrfBlockedError(`Invalid URL: ${rawUrl}`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SsrfBlockedError(
      `Blocked non-HTTP(S) scheme: ${url.protocol}`
    );
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (isBlockedHostname(hostname)) {
    throw new SsrfBlockedError(`Blocked internal hostname: ${hostname}`);
  }

  // Direct IP literal check
  if (isIP(hostname) !== 0) {
    if (isBlockedIp(hostname)) {
      throw new SsrfBlockedError(`Blocked private/reserved IP: ${hostname}`);
    }
    return { url, resolvedAddresses: [hostname] };
  }

  // Resolve DNS and verify every returned IP address
  let records: Array<{ address: string; family: number }>;
  try {
    records = await dnsLookup(hostname);
  } catch {
    throw new SsrfBlockedError(`DNS resolution failed for host: ${hostname}`);
  }

  if (records.length === 0) {
    throw new SsrfBlockedError(`No DNS records found for host: ${hostname}`);
  }

  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new SsrfBlockedError(
        `Blocked resolved private/reserved IP (${record.address}) for host ${hostname}`
      );
    }
  }

  return {
    url,
    resolvedAddresses: records.map((r) => r.address),
  };
}
