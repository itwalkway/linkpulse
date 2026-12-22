import type { Metadata } from "next";
import { buildApplicationJsonLd } from "@/lib/seo/jsonld";
import { FreeScanForm } from "@/src/components/free-scan-form";
import { SiteFooter, SiteHeader } from "@/src/components/site-shell";

export const metadata: Metadata = {
  title: "Free YouTube Broken Link Checker (Zero-OAuth)",
  description:
    "Audit 50 representative YouTube video descriptions (15 newest + 35 top-view & older from up to ~250 recent uploads) for 404s, Soft-404s, stripped affiliate params, and expired resource links.",
  alternates: {
    canonical: "/tools/youtube-broken-link-checker",
  },
};

export default function YouTubeBrokenLinkCheckerPage() {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");

  const jsonLd = buildApplicationJsonLd("WebApplication", {
    name: "LinkPulse YouTube Broken Link Checker",
    description:
      "Free zero-OAuth tool to scan YouTube video descriptions for broken affiliate links, stripped tracking params, and dead resource URLs.",
    url: `${baseUrl}/tools/youtube-broken-link-checker`,
    applicationCategory: "UtilitiesApplication",
    offers: {
      price: "0",
      priceCurrency: "USD",
    },
  });

  return (
    <div className="flex min-h-screen flex-col bg-white text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

      <main className="flex-1">
        <section className="border-b border-zinc-200/80 bg-zinc-50/60 py-14 sm:py-20 dark:border-zinc-800 dark:bg-zinc-900/30">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
              Free Creator Tool
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              YouTube Broken Link Checker
            </h1>
            <p className="mt-3 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
              Paste your YouTube channel URL or{" "}
              <code className="rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-sm dark:bg-zinc-800">
                @handle
              </code>{" "}
              to scan a 50-video mix (15 newest + 35 top-view &amp; older
              videos from up to ~250 recent uploads). No login, no browser
              extension, and no YouTube OAuth required.
            </p>

            <div className="mt-7">
              <FreeScanForm />
            </div>
          </div>
        </section>

        <section className="py-14">
          <div className="mx-auto max-w-3xl space-y-10 px-4 sm:px-6">
            <div>
              <h2 className="text-xl font-bold tracking-tight">How it works</h2>
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                <li>
                  <strong className="text-zinc-950 dark:text-zinc-50">
                    1. Public description sync:
                  </strong>{" "}
                  Fetches your channel&apos;s uploads playlist and recent video
                  descriptions using public YouTube Data API v3 endpoints.
                </li>
                <li>
                  <strong className="text-zinc-950 dark:text-zinc-50">
                    2. Smart extraction &amp; normalization:
                  </strong>{" "}
                  Filters out social profile noise, flags formatting typos like{" "}
                  <code>htps://</code>, and groups identical affiliate/tool
                  links across all affected videos.
                </li>
                <li>
                  <strong className="text-zinc-950 dark:text-zinc-50">
                    3. Hop-by-hop health inspection:
                  </strong>{" "}
                  Checks HTTP status, Soft-404 cues, stripped{" "}
                  <code>?ref</code> / <code>?via</code> / <code>?aff</code> /{" "}
                  <code>?fp_ref</code> / <code>?tag</code> /{" "}
                  <code>?utm_source</code> parameters, and Discord / Drive /
                  Notion / <code>goo.gl</code> rot.
                </li>
              </ol>
            </div>

            <div>
              <h2 className="text-xl font-bold tracking-tight">
                What gets flagged
              </h2>
              <div className="mt-4 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
                    <tr>
                      <th className="px-4 py-3 font-medium">Issue Type</th>
                      <th className="px-4 py-3 font-medium">What it means</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    <tr>
                      <td className="px-4 py-3 font-medium">
                        Broken / Soft-404
                      </td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                        404/410, NXDOMAIN, or 200 OK pages showing &ldquo;page
                        not found&rdquo; or &ldquo;offer expired&rdquo;.
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium">Param Dropped</td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                        A redirect chain stripped your affiliate query parameter
                        before reaching the landing page.
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium">Special Rot</td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                        Expired Discord invites, Drive/Notion permission walls,
                        or deprecated <code>goo.gl</code> links.
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium">
                        Needs Manual Check
                      </td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                        403/429/Cloudflare or JS-rendered pages that shouldn&apos;t
                        be falsely marked broken.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
