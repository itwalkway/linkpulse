import type { Metadata } from "next";
import Link from "next/link";
import {
  Check,
  FolderCheck,
  Layers,
  LockOpen,
  ShieldCheck,
} from "lucide-react";
import { buildApplicationJsonLd } from "@/lib/seo/jsonld";
import { FreeScanForm } from "@/src/components/free-scan-form";
import { SiteFooter, SiteHeader } from "@/src/components/site-shell";

export const metadata: Metadata = {
  title: "LinkPulse — Zero-OAuth YouTube Affiliate & Link Safety Radar",
  description:
    "Find silent affiliate revenue leaks across your old YouTube videos—without changing a single link or giving OAuth access.",
  alternates: {
    canonical: "/",
  },
};

const WHY_DIFFERENT = [
  {
    icon: ShieldCheck,
    title: "No YouTube OAuth Required",
    description:
      "LinkPulse reads only public channel and video descriptions via YouTube Data API v3. We never ask for write access to your channel.",
  },
  {
    icon: Layers,
    title: "Grouped by Vendor & URL",
    description:
      "Instead of 400 noisy rows, see '1 broken link → 18 affected videos' sorted by views with exact line snippets and YouTube Studio edit links.",
  },
  {
    icon: FolderCheck,
    title: "Discord, Drive, Notion & ?ref Checks",
    description:
      "Detects expired Discord invites, restricted Google Drive/Notion links, deprecated goo.gl URLs, Soft-404s, and stripped ?ref/?via/?aff/?tag params.",
  },
  {
    icon: LockOpen,
    title: "Zero Link-Shortener Lock-in",
    description:
      "Keep your direct vendor and affiliate URLs. LinkPulse monitors your existing descriptions without wrapping or proxying a single link.",
  },
] as const;

const FAQS = [
  {
    q: "Do I need to connect my Google account or grant YouTube OAuth?",
    a: "No. LinkPulse only inspects publicly visible video descriptions. When you want to fix a broken link, we give you the exact line number and a direct link to YouTube Studio.",
  },
  {
    q: "How do you avoid false alarms from temporary downtime or Cloudflare?",
    a: "Hard 404/410 and DNS errors go through a 2-stage retry (6–12 hours apart) before being marked Confirmed Broken. Bot-protected 403/429/Cloudflare responses are labeled Needs Manual Check rather than falsely marked broken.",
  },
  {
    q: "What does affiliate parameter stripping detection check?",
    a: "LinkPulse follows redirects hop-by-hop and compares your initial query parameters (?ref, ?via, ?aff, ?fp_ref, ?tag, ?utm_source) against the final destination URL, flagging cases where a redirect drops tracking parameters.",
  },
  {
    q: "Why not just use a link shortener?",
    a: "Link shorteners require replacing every URL across your catalog and create permanent redirect dependency. LinkPulse monitors the links you already have.",
  },
] as const;

export default function HomePage() {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");

  const jsonLd = buildApplicationJsonLd("SoftwareApplication", {
    name: "LinkPulse",
    description:
      "Zero-OAuth YouTube affiliate and resource link safety radar for Tech and SaaS creators.",
    url: baseUrl,
    applicationCategory: "BusinessApplication",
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
        {/* Hero */}
        <section className="border-b border-zinc-200/80 bg-zinc-50/60 py-16 sm:py-24 dark:border-zinc-800 dark:bg-zinc-900/30">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
              Built for Tech &amp; SaaS YouTubers
            </span>
            <h1 className="mt-5 text-3xl font-bold tracking-tight text-zinc-950 sm:text-5xl dark:text-zinc-50">
              Find silent affiliate revenue leaks across your old YouTube
              videos—without changing a single link or giving OAuth access.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-400">
              Scan a 50-video mix (15 newest + 35 top-view &amp; older videos from
              up to ~250 recent uploads) in seconds. Catch broken sponsor URLs,
              stripped{" "}
              <code className="rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-sm dark:bg-zinc-800">
                ?ref
              </code>{" "}
              parameters, and expired Discord, Drive, or Notion resources.
            </p>

            <div id="free-scanner" className="mx-auto mt-8 max-w-xl scroll-mt-24 text-left">
              <FreeScanForm />
            </div>
          </div>
        </section>

        {/* Why Different */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Designed for evergreen creator catalogs
              </h2>
              <p className="mt-2 text-sm text-zinc-600 sm:text-base dark:text-zinc-400">
                Calm, actionable monitoring without touching your existing
                descriptions or risking your YouTube credentials.
              </p>
            </div>

            <div className="mt-10 grid gap-6 sm:grid-cols-2">
              {WHY_DIFFERENT.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 font-semibold">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Pricing Preview (Beta / Early Access) */}
        <section className="border-y border-zinc-200/80 bg-zinc-50/60 py-16 sm:py-20 dark:border-zinc-800 dark:bg-zinc-900/30">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
                  Beta / Early Access Pricing
                </span>
                <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                  Simple plans as your catalog grows
                </h2>
              </div>
              <p className="text-sm text-zinc-500">
                Billing opens post-beta. Free scan is live now.
              </p>
            </div>

            <div className="mt-8 grid gap-6 sm:grid-cols-3">
              <div className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
                <div>
                  <div className="text-sm font-medium text-zinc-500">
                    Free Scan
                  </div>
                  <div className="mt-2 text-3xl font-bold">$0</div>
                  <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                    Instant public audit of a 50-video mix (15 newest + 35
                    top-view &amp; older from up to ~250 recent uploads).
                  </p>
                  <ul className="mt-5 space-y-2 text-sm text-zinc-700 dark:text-zinc-300">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      1 public scan · no login or OAuth
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      50-video mix (15 newest + 35 top-view/older)
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      Vendor-grouped queue &amp; Studio edit links
                    </li>
                  </ul>
                </div>

                <div className="mt-6 pt-2">
                  <a
                    href="#free-scanner"
                    className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Run Free Scan
                  </a>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl border-2 border-emerald-600 bg-white p-6 dark:bg-zinc-900">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-emerald-600">
                      Creator (Beta)
                    </span>
                    <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      Early Access
                    </span>
                  </div>
                  <div className="mt-2 text-3xl font-bold">~$19/mo</div>
                  <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    or ~$15/mo billed yearly (planned post-beta)
                  </p>
                  <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                    Weekly automated monitoring for growing channels.
                  </p>
                  <ul className="mt-5 space-y-2 text-sm text-zinc-700 dark:text-zinc-300">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      Up to 3 channels · 500 monitored videos/mo
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      Weekly auto-checks &amp; 2-stage retry alerts
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      CSV export, Find/Replace &amp; shareable links
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      Weekly All-Clear digest
                    </li>
                  </ul>
                </div>

                <div className="mt-6 space-y-2 pt-2">
                  <Link
                    href="/auth/signup?plan=creator"
                    prefetch={false}
                    className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700"
                  >
                    Start Free Beta
                  </Link>
                  <p className="text-center text-[11px] text-zinc-500">
                    No credit card required during beta
                  </p>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
                <div>
                  <div className="text-sm font-medium text-zinc-500">
                    Pro (Beta)
                  </div>
                  <div className="mt-2 text-3xl font-bold">~$39/mo</div>
                  <p className="mt-1 text-xs font-medium text-zinc-500">
                    or ~$31/mo billed yearly (planned post-beta)
                  </p>
                  <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                    Deep back-catalog coverage for established creators.
                  </p>
                  <ul className="mt-5 space-y-2 text-sm text-zinc-700 dark:text-zinc-300">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      Up to 10 channels · 2,000 monitored videos/mo
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      48h/daily check target &amp; deeper catalog
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      Redirect &amp; affiliate param history
                    </li>
                  </ul>
                </div>

                <div className="mt-6 space-y-2 pt-2">
                  <Link
                    href="/auth/signup?plan=pro"
                    prefetch={false}
                    className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Request Early Access
                  </Link>
                  <p className="text-center text-[11px] text-zinc-500">
                    No credit card required during beta
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Honest FAQ */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className="text-2xl font-bold tracking-tight">
              Frequently Asked Questions
            </h2>
            <dl className="mt-8 space-y-6">
              {FAQS.map((item) => (
                <div
                  key={item.q}
                  className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-800"
                >
                  <dt className="font-semibold text-zinc-950 dark:text-zinc-50">
                    {item.q}
                  </dt>
                  <dd className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {item.a}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-10 flex flex-wrap gap-4 text-sm">
              <Link
                href="/tools/youtube-broken-link-checker"
                className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                Try the YouTube Broken Link Checker →
              </Link>
              <Link
                href="/vs/geniuslink"
                className="text-zinc-600 hover:underline dark:text-zinc-400"
              >
                Compare vs Geniuslink
              </Link>
              <Link
                href="/vs/tubebuddy"
                className="text-zinc-600 hover:underline dark:text-zinc-400"
              >
                Compare vs TubeBuddy
              </Link>
              <Link
                href="/vs/brokentube"
                className="text-zinc-600 hover:underline dark:text-zinc-400"
              >
                Compare vs BrokenTube
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
