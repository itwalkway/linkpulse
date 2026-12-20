import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/src/components/site-shell";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms of Service for LinkPulse, the zero-OAuth YouTube affiliate and resource link monitoring tool.",
  alternates: {
    canonical: "/terms",
  },
};

export default function TermsPage() {
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || null;

  return (
    <div className="flex min-h-screen flex-col bg-white text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <SiteHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">Terms of Service</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Last updated: December 20, 2026
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              1. Beta / Early Access Service
            </h2>
            <p>
              LinkPulse is currently offered in Beta / Early Access. Features,
              scan quotas, and monitoring cadences may evolve as we improve
              reliability and coverage.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              2. Acceptable Use
            </h2>
            <p>
              You agree not to abuse, automate, or attempt to bypass scan rate
              limits, probe internal or private network addresses, or use
              LinkPulse to harass or scrape third-party services outside normal
              public link health verification.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              3. Best-Effort Link Checks &amp; Disclaimer
            </h2>
            <p>
              Link health checks, Soft-404 heuristics, redirect inspection, and
              estimated click metrics are provided on a best-effort basis &ldquo;as
              is&rdquo;. Third-party websites may return HTTP 403/429/503
              responses, WAF challenges, or session-cookie affiliate tracking
              that automated checks cannot fully verify. LinkPulse makes no
              guarantee against third-party downtime, affiliate program changes,
              or revenue loss.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              4. Account Termination
            </h2>
            <p>
              We may suspend or terminate accounts that violate these terms or
              abuse infrastructure limits. You may stop using LinkPulse and
              delete your saved channels at any time.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              5. Contact
            </h2>
            <p>
              {supportEmail ? (
                <>
                  Questions about these terms can be sent to{" "}
                  <a
                    href={`mailto:${supportEmail}`}
                    className="font-medium text-emerald-700 underline dark:text-emerald-400"
                  >
                    {supportEmail}
                  </a>
                  .
                </>
              ) : (
                "Contact details will be published here once the support inbox is configured."
              )}
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
