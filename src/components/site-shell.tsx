import Link from "next/link";
import { Activity } from "lucide-react";

export function SiteHeader() {
  return (
    <header className="border-b border-zinc-200/80 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-600 text-white">
            <Activity className="h-4 w-4" />
          </span>
          <span>LinkPulse</span>
        </Link>

        <nav className="flex items-center gap-5 text-sm text-zinc-600 dark:text-zinc-400">
          <Link
            href="/tools/youtube-broken-link-checker"
            className="hover:text-zinc-950 dark:hover:text-zinc-50"
          >
            Free Checker
          </Link>
          <Link
            href="/vs/geniuslink"
            className="hover:text-zinc-950 dark:hover:text-zinc-50"
          >
            vs Geniuslink
          </Link>
          <Link
            href="/vs/tubebuddy"
            className="hover:text-zinc-950 dark:hover:text-zinc-50"
          >
            vs TubeBuddy
          </Link>
          <Link
            href="/vs/brokentube"
            className="hover:text-zinc-950 dark:hover:text-zinc-50"
          >
            vs BrokenTube
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || null;

  return (
    <footer className="mt-auto border-t border-zinc-200/80 bg-zinc-50/70 py-8 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
      <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <span className="font-medium text-zinc-900 dark:text-zinc-100">
            LinkPulse
          </span>{" "}
          — Zero-OAuth YouTube Affiliate &amp; Resource Link Radar.
        </div>
        <div className="flex flex-wrap gap-5">
          <Link
            href="/tools/youtube-broken-link-checker"
            className="hover:text-zinc-950 dark:hover:text-zinc-50"
          >
            Broken Link Checker
          </Link>
          <Link
            href="/vs/geniuslink"
            className="hover:text-zinc-950 dark:hover:text-zinc-50"
          >
            LinkPulse vs Geniuslink
          </Link>
          <Link
            href="/vs/tubebuddy"
            className="hover:text-zinc-950 dark:hover:text-zinc-50"
          >
            LinkPulse vs TubeBuddy
          </Link>
          <Link
            href="/vs/brokentube"
            className="hover:text-zinc-950 dark:hover:text-zinc-50"
          >
            LinkPulse vs BrokenTube
          </Link>
          <Link
            href="/privacy"
            className="hover:text-zinc-950 dark:hover:text-zinc-50"
          >
            Privacy
          </Link>
          <Link
            href="/terms"
            className="hover:text-zinc-950 dark:hover:text-zinc-50"
          >
            Terms
          </Link>
          {supportEmail ? (
            <a
              href={`mailto:${supportEmail}`}
              className="hover:text-zinc-950 dark:hover:text-zinc-50"
            >
              Support
            </a>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
