import type { MetadataRoute } from "next";

const PUBLIC_ROUTES = [
  "/",
  "/tools/youtube-broken-link-checker",
  "/vs/geniuslink",
  "/vs/tubebuddy",
  "/vs/brokentube",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");

  return PUBLIC_ROUTES.map((route) => ({
    url: `${baseUrl}${route === "/" ? "" : route}`,
    changeFrequency: route === "/" ? "weekly" : "monthly",
    priority: route === "/" ? 1.0 : 0.8,
  }));
}
