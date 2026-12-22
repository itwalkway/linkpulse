import { NextResponse, type NextRequest } from "next/server";

const NOINDEX_PREFIXES = [
  "/dashboard",
  "/auth",
  "/settings",
  "/scan",
  "/share",
  "/api",
];

function isNoindexHost(host: string): boolean {
  const normalized = host.split(":")[0]?.toLowerCase() ?? "";
  return (
    normalized.endsWith(".vercel.app") ||
    normalized === "localhost" ||
    normalized === "127.0.0.1"
  );
}

function isNoindexPath(pathname: string): boolean {
  return NOINDEX_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function proxy(request: NextRequest) {
  const response = NextResponse.next();

  const allowIndexing = process.env.NEXT_PUBLIC_ALLOW_INDEXING === "true";
  const host = request.headers.get("host") ?? "";
  const { pathname } = request.nextUrl;

  if (!allowIndexing || isNoindexHost(host) || isNoindexPath(pathname)) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
