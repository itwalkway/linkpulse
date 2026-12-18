import type { Metadata } from "next";
import Link from "next/link";
import { buildApplicationJsonLd } from "@/lib/seo/jsonld";
import { SiteFooter, SiteHeader } from "@/src/components/site-shell";

export const metadata: Metadata = {
  title: "LinkPulse vs Geniuslink — Link Monitoring Without Link Migration",
  description:
    "An honest comparison between LinkPulse and Geniuslink for YouTube creators: when link wrapping shines vs zero-migration description monitoring.",
  alternates: {
    canonical: "/vs/geniuslink",
  },
};

export default function VsGeniuslinkPage() {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");

  const jsonLd = buildApplicationJsonLd("SoftwareApplication", {
    name: "LinkPulse",
    description:
      "Zero-OAuth YouTube affiliate & resource link monitoring compared with Geniuslink.",
    url: `${baseUrl}/vs/geniuslink`,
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
          LinkPulse vs Geniuslink
        </h1>
        <p className="mt-3 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
          Geniuslink and LinkPulse solve different parts of the creator link
          problem. Here is an honest breakdown of where each tool fits.
        </p>

        <div className="mt-8 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
              <tr>
                <th className="px-4 py-3.5 font-semibold">Capability</th>
                <th className="px-4 py-3.5 font-semibold text-emerald-700 dark:text-emerald-400">
                  LinkPulse
                </th>
                <th className="px-4 py-3.5 font-semibold">Geniuslink</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  Works on existing YouTube links without editing descriptions
                </td>
                <td className="px-4 py-3.5">
                  Yes — monitors raw URLs already in your descriptions
                </td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Requires replacing links with Geniuslink short URLs
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  YouTube OAuth requirement
                </td>
                <td className="px-4 py-3.5">None (public channel scan)</td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Optional / separate from YouTube descriptions
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  Amazon geo-localization &amp; Choice Pages
                </td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Not offered (monitoring only)
                </td>
                <td className="px-4 py-3.5">
                  Yes — core strength for Amazon Associates
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  Affiliate param stripping detection (?ref, ?via, ?fp_ref)
                </td>
                <td className="px-4 py-3.5">
                  Yes — hop-by-hop redirect inspection
                </td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Focused on managed routing rather than raw link auditing
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium">
                  Discord / Drive / Notion / goo.gl checks
                </td>
                <td className="px-4 py-3.5">Built-in</td>
                <td className="px-4 py-3.5 text-zinc-600 dark:text-zinc-400">
                  Not specialized for creator resource rot
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
            <h2 className="font-semibold">When Geniuslink shines</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              If you heavily promote Amazon products to an international
              audience and want geo-routed storefront links or Choice Pages,
              Geniuslink is purpose-built for that workflow.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 dark:border-emerald-900 dark:bg-emerald-950/20">
            <h2 className="font-semibold">When LinkPulse wins</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              If you have 50–500+ older Tech/SaaS videos full of direct vendor
              URLs,{" "}
              <code>?via</code>/<code>?ref</code> links, and Discord/Notion
              resources—and you do not want to rewrite your catalog or take on
              link-shortener lock-in—LinkPulse audits everything in seconds.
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
