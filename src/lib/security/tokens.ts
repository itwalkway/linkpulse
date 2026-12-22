import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function generateAccessToken(): string {
  return randomBytes(32).toString("base64url");
}

export function generateShareToken(): string {
  return randomBytes(24).toString("base64url");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function verifyTokenHash(token: string, expectedHash: string): boolean {
  if (!token || !expectedHash) return false;
  const actualHash = sha256Hex(token);
  const actualBuf = Buffer.from(actualHash, "utf8");
  const expectedBuf = Buffer.from(expectedHash, "utf8");
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

export function hashClientIp(ip: string): string {
  const salt =
    process.env.CRON_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "linkpulse-local-salt";
  return sha256Hex(`${salt}:${ip}`);
}
