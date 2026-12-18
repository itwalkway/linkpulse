import type { Metadata } from "next";
import Link from "next/link";
import { buildApplicationJsonLd } from "@/lib/seo/jsonld";
import { SiteFooter, SiteHeader } from "@/src/components/site-shell";

export const metadata: Metadata = {
  title: "LinkPulse vs TubeBuddy — Dedicated Link Safety vs Channel Suite",
  description:
    "An honest comparison between LinkPulse and TubeBuddy: zero-OAuth affiliate & resource link monitoring vs all-in-one YouTube SEO and bulk editing.",
  alternates: {
    canonical: "/vs/tubebuddy",
  },
};

export default function VsTubeBuddyPage() {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");

  const jsonLd = buildApplicationJsonLd("SoftwareApplication", {
    name: "LinkPulse",
    description:
      "Zero-OAuth YouTube affiliate & resource link monitoring compared with TubeBuddy.",
    url: `${baseUrl}/vs/tubebuddy`,
    applicationCategory: "BusinessApplication",
  });

  return (
    <div className="flex min-h-screen flex-col bg-white text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-14 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
          Comparison
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
          LinkPulse vs TubeBuddy
        </h1>
        <p className="mt-3 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
          TubeBuddy is a broad YouTube growth and channel-management suite.
          LinkPulse is a focused, zero-OAuth radar for affiliate and resource
          link health.
        </p>

        <div className="mt-8 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
              <tr>
                <th className="px-4 py-3.5 font-semibold">Capability</th>
                <th className="px-4 py-3.5 font-semibold text-emerald-700 dark:text-emerald-400">
                  LinkPulse
                </th>
                <th className="px-4 py-3.5 font-semibold">TubeBuddy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  YouTube OAuth / Browser Extension
                </td>
                <td className="px-4 py-3.5">
                  Zero OAuth, web-based public scan
                </td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Requires Google OAuth &amp; Chrome extension
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  Keyword research, A/B thumbnails &amp; bulk description
                  find/replace
                </td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Not offered (read-only safety radar)
                </td>
                <td className="px-4 py-3.5">
                  Yes — core strength for channel SEO &amp; bulk edits
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  Soft-404 &amp; stripped affiliate param (?ref, ?via) detection
                </td>
                <td className="px-4 py-3.5">
                  Yes — automated hop-by-hop + HTML checks
                </td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Not specialized for redirect param stripping or Soft-404s
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  2-stage retry to prevent false alarms
                </td>
                <td className="px-4 py-3.5">
                  Yes (6–12h re-check + Needs Manual Check for 403/429)
                </td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  No automated weekly background link radar
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  Vendor/URL grouped fix queue by view velocity
                </td>
                <td className="px-4 py-3.5">Built-in</td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Not grouped by revenue/view impact
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
            <h2 className="font-semibold">When TubeBuddy shines</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              If you need thumbnail A/B testing, tag/keyword research, or bulk
              find-and-replace across hundreds of descriptions inside YouTube
              Studio, TubeBuddy is built for those workflows.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 dark:border-emerald-900 dark:bg-emerald-950/20">
            <h2 className="font-semibold">When LinkPulse wins</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              If you want continuous, zero-OAuth monitoring that catches silent
              affiliate parameter drops, expired Discord/Drive/Notion links, and
              Soft-404s without granting write access to your channel, LinkPulse
              is purpose-built for it.
            </p>
          </div>
        </div>

        <div className="mt-10">
          <Link
            href="/tools/youtube-broken-link-checker"
            className="inline-flex items-center rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Run a free zero-OAuth scan →
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
