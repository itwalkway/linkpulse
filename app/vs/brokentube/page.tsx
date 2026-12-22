import type { Metadata } from "next";
import Link from "next/link";
import { buildApplicationJsonLd } from "@/lib/seo/jsonld";
import { SiteFooter, SiteHeader } from "@/src/components/site-shell";

export const metadata: Metadata = {
  title: "LinkPulse vs BrokenTube — Zero-OAuth Link & Affiliate Radar",
  description:
    "An honest comparison between LinkPulse and BrokenTube for YouTube creators: zero-OAuth affiliate param leak detection vs OAuth + Chrome extension workflows.",
  alternates: {
    canonical: "/vs/brokentube",
  },
};

export default function VsBrokenTubePage() {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");

  const jsonLd = buildApplicationJsonLd("SoftwareApplication", {
    name: "LinkPulse",
    description:
      "Zero-OAuth YouTube affiliate & resource link monitoring compared with BrokenTube.",
    url: `${baseUrl}/vs/brokentube`,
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
          LinkPulse vs BrokenTube
        </h1>
        <p className="mt-3 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
          Both LinkPulse and BrokenTube help YouTubers catch dead links in older
          videos, but they take different approaches to permissions, affiliate
          tracking, and bulk editing.
        </p>

        <div className="mt-8 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
              <tr>
                <th className="px-4 py-3.5 font-semibold">Capability</th>
                <th className="px-4 py-3.5 font-semibold text-emerald-700 dark:text-emerald-400">
                  LinkPulse
                </th>
                <th className="px-4 py-3.5 font-semibold">BrokenTube</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  YouTube OAuth &amp; Browser Extension
                </td>
                <td className="px-4 py-3.5">
                  Zero OAuth, no extension required (public API scan)
                </td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Uses Google OAuth &amp; Chrome extension for bulk updates
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  Affiliate param stripping (?ref, ?via, ?fpr, ?ps_partner_key)
                </td>
                <td className="px-4 py-3.5">
                  Yes — hop-by-hop redirect tracking &amp; leak alerts
                </td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Focused primarily on broken URL &amp; product availability
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  Visible-text Soft-404 &amp; Needs Manual Check filtering
                </td>
                <td className="px-4 py-3.5">
                  Yes — strips script/hydration noise &amp; separates 403/WAF
                </td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Standard link &amp; status checks
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  Pinned comments &amp; Amazon stock checks
                </td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Not offered (video descriptions only)
                </td>
                <td className="px-4 py-3.5">
                  Yes — scans pinned comments &amp; Amazon product availability
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  In-place bulk description replacement
                </td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Read-only (CSV export, Find/Replace copy &amp; Studio links)
                </td>
                <td className="px-4 py-3.5">
                  Yes — Chrome extension bulk find &amp; replace
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium">Pricing model</td>
                <td className="px-4 py-3.5">
                  Free scan; flat planned tiers (~$19–$39/mo post-beta)
                </td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Subscription tiers based on channel/scan volume
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
            <h2 className="font-semibold">When BrokenTube shines</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              If you run an Amazon-heavy review channel, rely on pinned comment
              links, and want a Chrome extension to push bulk edits directly
              through YouTube Studio, BrokenTube is built around that workflow.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 dark:border-emerald-900 dark:bg-emerald-950/20">
            <h2 className="font-semibold">When LinkPulse wins</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              If you want zero-OAuth security, no browser extension, and
              automated detection of silent SaaS affiliate parameter leaks,
              expired Discord/Drive/Notion links, and Soft-404s—with CSV export
              and read-only share links for your editor—LinkPulse keeps things
              simple and safe.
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
