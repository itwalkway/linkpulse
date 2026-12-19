import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Link2,
  ShieldAlert,
} from "lucide-react";
import { ScanVideoList } from "@/src/components/scan-video-list";
import { getRegistrableDomain } from "@/src/lib/scanner/checker";
import { verifyTokenHash } from "@/src/lib/security/tokens";
import { deduplicateVideoOccurrences } from "@/src/lib/scanner/dedup";
import { getSupabaseAdmin } from "@/src/lib/supabase/admin";
import { SiteFooter, SiteHeader } from "@/src/components/site-shell";

export const metadata: Metadata = {
  title: "Channel Scan Report",
  robots: {
    index: false,
    follow: false,
  },
};

type ScanPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string }>;
};

interface IssueBadgeConfig {
  label: string;
  classes: string;
}

const STATUS_BADGES: Record<string, IssueBadgeConfig> = {
  confirmed_broken: {
    label: "Broken",
    classes:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900",
  },
  suspect_fail: {
    label: "Broken (Retry Pending)",
    classes:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900",
  },
  param_dropped: {
    label: "Param Dropped",
    classes:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900",
  },
  redirect_changed: {
    label: "Redirected",
    classes:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900",
  },
  soft_404: {
    label: "Broken (Soft-404)",
    classes:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900",
  },
  special_rot: {
    label: "Special Rot",
    classes:
      "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-900",
  },
  format_typo: {
    label: "Formatting Typo",
    classes:
      "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-900",
  },
  needs_manual_check: {
    label: "Needs Manual Check",
    classes:
      "bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
  },
};

const CATEGORY_LABELS: Record<string, string> = {
  affiliate_tool: "Affiliate / Tool",
  discord: "Discord",
  drive_notion: "Drive / Notion",
  googl: "goo.gl",
  resource: "Resource",
  social: "Social Profile",
  other: "Other",
};

const SEVERITY_RANK: Record<string, number> = {
  confirmed_broken: 0,
  suspect_fail: 0,
  soft_404: 0,
  param_dropped: 1,
  special_rot: 1,
  redirect_changed: 2,
  format_typo: 3,
};

function getSkippedReason(link: TrackedLinkRow): string {
  const domain = link.vendor_domain.toLowerCase();
  if (domain === "youtube.com" || domain === "youtu.be") {
    return "YouTube internal link";
  }
  if (link.link_category === "social") {
    return "Social profile (social)";
  }
  return `Unmonitored (${CATEGORY_LABELS[link.link_category] ?? link.link_category})`;
}

interface OccurrenceRow {
  line_number: number;
  line_snippet: string;
  videos: {
    youtube_video_id: string;
    title: string | null;
    view_count: number;
  } | null;
}

function buildLinkStats(link: TrackedLinkRow) {
  return deduplicateVideoOccurrences(
    link.video_links
      .filter((vl) => vl.videos !== null)
      .map((vl) => ({
        videoId: vl.videos!.youtube_video_id,
        youtubeVideoId: vl.videos!.youtube_video_id,
        videoTitle: vl.videos!.title || vl.videos!.youtube_video_id,
        viewCount: Number(vl.videos!.view_count ?? 0),
        lineNumber: vl.line_number,
        lineSnippet: vl.line_snippet,
      }))
  );
}

interface TrackedLinkRow {
  id: string;
  normalized_url: string;
  vendor_domain: string;
  link_category: string;
  status: string;
  http_status: number | null;
  final_url: string | null;
  dropped_params: string[] | null;
  status_reason: string | null;
  is_monitored: boolean;
  video_links: OccurrenceRow[];
}

function AccessDeniedState() {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-600" />
      <h1 className="mt-4 text-xl font-semibold text-zinc-950 dark:text-zinc-50">
        Invalid or missing scan access token
      </h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        Public scan reports require the private token link generated when the
        scan ran. Run a fresh scan below to inspect any channel.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
      >
        Run a new free scan
      </Link>
    </div>
  );
}

async function ScanReportContent({ params, searchParams }: ScanPageProps) {
  const { id } = await params;
  const { t: token } = await searchParams;

  if (!token) {
    return <AccessDeniedState />;
  }

  const supabase = getSupabaseAdmin();

  const { data: job, error: jobErr } = await supabase
    .from("scan_jobs")
    .select(
      "id, channel_id, status, videos_scanned, links_found, issues_found, access_token_hash, created_at"
    )
    .eq("id", id)
    .maybeSingle();

  if (jobErr || !job) {
    notFound();
  }

  if (
    !job.access_token_hash ||
    !verifyTokenHash(token, job.access_token_hash as string)
  ) {
    return <AccessDeniedState />;
  }

  const { data: channel } = await supabase
    .from("channels")
    .select("id, title, handle, youtube_channel_id")
    .eq("id", job.channel_id)
    .single();

  const { data: rawLinks } = await supabase
    .from("tracked_links")
    .select(
      `
      id,
      normalized_url,
      vendor_domain,
      link_category,
      status,
      http_status,
      final_url,
      dropped_params,
      status_reason,
      is_monitored,
      video_links (
        line_number,
        line_snippet,
        videos (
          youtube_video_id,
          title,
          view_count
        )
      )
    `
    )
    .eq("channel_id", job.channel_id);

  const links = (rawLinks ?? []) as unknown as TrackedLinkRow[];
  const monitoredLinksCount = links.filter((l) => l.is_monitored).length;
  const unmonitoredCount = links.length - monitoredLinksCount;

  const actionableIssueCount = links.filter(
    (l) => l.status in STATUS_BADGES && l.status !== "needs_manual_check"
  ).length;
  const manualCheckCount = links.filter(
    (l) => l.status === "needs_manual_check"
  ).length;

  const actionableIssuesWithStats = links
    .filter((l) => l.status in STATUS_BADGES && l.status !== "needs_manual_check")
    .map((l) => ({ link: l, stats: buildLinkStats(l) }))
    .sort((a, b) => {
      const rankA = SEVERITY_RANK[a.link.status] ?? 9;
      const rankB = SEVERITY_RANK[b.link.status] ?? 9;
      if (rankA !== rankB) return rankA - rankB;
      return b.stats.combinedViews - a.stats.combinedViews;
    });

  const manualCheckLinksWithStats = links
    .filter((l) => l.status === "needs_manual_check")
    .map((l) => ({ link: l, stats: buildLinkStats(l) }))
    .sort((a, b) => b.stats.combinedViews - a.stats.combinedViews);

  // Group Needs Manual Check entries by registrable root domain
  const manualGroupsMap = new Map<
    string,
    Array<{ link: TrackedLinkRow; stats: ReturnType<typeof buildLinkStats> }>
  >();
  for (const item of manualCheckLinksWithStats) {
    const root = getRegistrableDomain(item.link.vendor_domain);
    const group = manualGroupsMap.get(root) ?? [];
    group.push(item);
    manualGroupsMap.set(root, group);
  }
  const manualGroups = Array.from(manualGroupsMap.entries()).sort(
    (a, b) => b[1].length - a[1].length
  );

  const healthyLinksWithStats = links
    .filter((l) => l.is_monitored && l.status === "healthy")
    .map((l) => ({ link: l, stats: buildLinkStats(l) }))
    .sort((a, b) => b.stats.combinedViews - a.stats.combinedViews);

  const skippedLinksWithStats = links
    .filter((l) => !l.is_monitored)
    .map((l) => ({ link: l, stats: buildLinkStats(l) }))
    .sort((a, b) => b.stats.combinedViews - a.stats.combinedViews);

  const pendingCount = links.filter(
    (l) => l.is_monitored && l.status === "pending"
  ).length;
  const healthyCount = healthyLinksWithStats.length;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      {/* Header & Summary */}
      <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-emerald-600">
              Free Zero-OAuth Scan Report
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              {channel?.title ?? "YouTube Channel"}
            </h1>
            {channel?.handle ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {channel.handle}
              </p>
            ) : null}
          </div>

          <Link
            href={`/auth/signup?claim=${encodeURIComponent(job.channel_id as string)}&t=${encodeURIComponent(token)}`}
            className="inline-flex items-center justify-center rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Save this channel &amp; enable weekly auto-monitoring (no OAuth
            required)
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-zinc-100 pt-5 sm:grid-cols-5 dark:border-zinc-800">
          <div>
            <div className="text-xs text-zinc-500">Videos Scanned</div>
            <div className="mt-1 text-xl font-semibold text-zinc-950 dark:text-zinc-50">
              {job.videos_scanned}
            </div>
          </div>
          <div>
            <div className="text-xs text-zinc-500">Unique Links Found</div>
            <div className="mt-1 text-xl font-semibold text-zinc-950 dark:text-zinc-50">
              {job.links_found}
            </div>
            <div className="mt-1.5 inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium leading-relaxed text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              <span>{monitoredLinksCount} monitored</span>
              <span aria-hidden="true">·</span>
              <span>{unmonitoredCount} skipped</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-zinc-500">Issues Flagged</div>
            <div className="mt-1 text-xl font-semibold text-amber-600">
              {actionableIssueCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-zinc-500">Needs Manual Check</div>
            <div className="mt-1 text-xl font-semibold text-zinc-700 dark:text-zinc-300">
              {manualCheckCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-zinc-500">Verified Healthy</div>
            <div className="mt-1 text-xl font-semibold text-emerald-600">
              {healthyCount}
            </div>
          </div>
        </div>

        {pendingCount > 0 ? (
          <p className="mt-4 rounded-md bg-zinc-50 px-3 py-2 text-xs text-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-300">
            {pendingCount} more {pendingCount === 1 ? "link is" : "links are"}{" "}
            queued to be checked — claim this channel to finish scanning
            automatically.
          </p>
        ) : null}
      </div>

      {/* Grouped Findings */}
      <section className="mt-8 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
            Priority Fix Queue (Grouped by Link)
          </h2>
          {actionableIssueCount > 0 ? (
            <span className="text-xs text-zinc-500">
              Sorted by severity &amp; combined views
            </span>
          ) : null}
        </div>

        {actionableIssuesWithStats.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-8 text-center dark:border-emerald-900 dark:bg-emerald-950/30">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
            <h3 className="mt-3 font-semibold text-zinc-950 dark:text-zinc-50">
              No broken or leaking links detected in the checked batch
            </h3>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Save this channel to run weekly background checks and get email
              alerts if a sponsor domain or affiliate parameter breaks later.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {actionableIssuesWithStats.map(({ link, stats }) => {
              const badge = STATUS_BADGES[link.status]!;

              return (
                <div
                  key={link.id}
                  className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.classes}`}
                        >
                          <AlertTriangle className="h-3 w-3" />
                          {badge.label}
                        </span>
                        <span className="text-xs font-medium text-zinc-500">
                          {stats.uniqueVideoCount}{" "}
                          {stats.uniqueVideoCount === 1 ? "video" : "videos"}
                          {stats.totalMentions > stats.uniqueVideoCount
                            ? ` (${stats.totalMentions} mentions)`
                            : ""}{" "}
                          · {stats.combinedViews.toLocaleString()} views
                        </span>
                      </div>

                      <div className="flex min-w-0 items-start gap-1.5 font-mono text-sm text-zinc-950 dark:text-zinc-50">
                        <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                        <span className="min-w-0 break-all [overflow-wrap:anywhere]">
                          {link.normalized_url}
                        </span>
                      </div>

                      {link.final_url &&
                      link.final_url !== link.normalized_url ? (
                        <p className="break-all [overflow-wrap:anywhere] font-mono text-xs text-zinc-500">
                          Final URL: {link.final_url}
                        </p>
                      ) : null}

                      {link.status_reason ? (
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">
                          Reason: {link.status_reason}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <ScanVideoList videos={stats.uniqueVideos} />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Collapsible Needs Manual Check (grouped by root domain) */}
      {manualCheckLinksWithStats.length > 0 ? (
        <section className="mt-6">
          <details className="group rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              <span className="flex items-center gap-2">
                <ChevronRight className="h-4 w-4 text-zinc-400 transition-transform group-open:rotate-90" />
                Needs Manual Check ({manualCheckLinksWithStats.length})
              </span>
              <span className="text-xs font-normal text-zinc-500">
                Anti-bot / network protected · {manualGroups.length}{" "}
                {manualGroups.length === 1 ? "domain" : "domains"}
              </span>
            </summary>

            <div className="divide-y divide-zinc-100 border-t border-zinc-100 dark:divide-zinc-800 dark:border-zinc-800">
              {manualGroups.map(([rootDomain, groupItems]) => (
                <details key={rootDomain} className="group/domain">
                  <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3 text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                    <span className="flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100">
                      <ChevronRight className="h-3.5 w-3.5 text-zinc-400 transition-transform group-open/domain:rotate-90" />
                      <span className="font-mono">{rootDomain}</span>
                      <span className="shrink-0 whitespace-nowrap rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-normal text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {groupItems.length}{" "}
                        {groupItems.length === 1 ? "link" : "links"}
                      </span>
                    </span>
                    <span className="text-xs text-zinc-500">
                      {groupItems[0]?.link.status_reason ?? "Verify manually"}
                    </span>
                  </summary>

                  <div className="divide-y divide-zinc-100 border-t border-zinc-100 bg-zinc-50/50 px-5 py-2 dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950/40">
                    {groupItems.map(({ link, stats }) => (
                      <div key={link.id} className="py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="min-w-0 break-all [overflow-wrap:anywhere] font-mono text-xs text-zinc-900 dark:text-zinc-100">
                            {link.normalized_url}
                          </span>
                          <span className="shrink-0 text-xs text-zinc-500">
                            {stats.uniqueVideoCount}{" "}
                            {stats.uniqueVideoCount === 1 ? "video" : "videos"}{" "}
                            · {stats.combinedViews.toLocaleString()} views
                          </span>
                        </div>
                        {link.status_reason ? (
                          <p className="mt-1 text-xs text-zinc-500">
                            {link.status_reason}
                          </p>
                        ) : null}
                        <ScanVideoList videos={stats.uniqueVideos} />
                      </div>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          </details>
        </section>
      ) : null}

      {/* Proof-of-Work Collapsible Sections */}
      <section className="mt-8 space-y-3">
        <details className="group rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            <span className="flex items-center gap-2">
              <ChevronRight className="h-4 w-4 text-zinc-400 transition-transform group-open:rotate-90" />
              Verified Healthy Links ({healthyLinksWithStats.length})
            </span>
            <span className="text-xs font-normal text-zinc-500">
              Checked &amp; passing
            </span>
          </summary>

          {healthyLinksWithStats.length === 0 ? (
            <div className="border-t border-zinc-100 px-5 py-4 text-xs text-zinc-500 dark:border-zinc-800">
              No verified healthy links in this batch yet.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 border-t border-zinc-100 dark:divide-zinc-800 dark:border-zinc-800">
              {healthyLinksWithStats.map(({ link, stats }) => {
                let finalHost: string | null = null;
                if (link.final_url && link.final_url !== link.normalized_url) {
                  try {
                    finalHost = new URL(link.final_url).hostname;
                  } catch {
                    finalHost = null;
                  }
                }
                const categoryLabel =
                  CATEGORY_LABELS[link.link_category] ?? link.link_category;

                return (
                  <div
                    key={link.id}
                    className="flex flex-col justify-between gap-2 px-5 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="break-all [overflow-wrap:anywhere] font-mono text-xs text-zinc-900 dark:text-zinc-100">
                        {link.normalized_url}
                      </div>
                      {link.final_url &&
                      link.final_url !== link.normalized_url ? (
                        <div className="break-all [overflow-wrap:anywhere] font-mono text-[11px] text-zinc-500">
                          Final URL{finalHost ? ` (${finalHost})` : ""}:{" "}
                          {link.final_url}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                        {categoryLabel}
                      </span>
                      <span className="text-zinc-500">
                        {stats.uniqueVideoCount}{" "}
                        {stats.uniqueVideoCount === 1 ? "video" : "videos"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </details>

        <details className="group rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            <span className="flex items-center gap-2">
              <ChevronRight className="h-4 w-4 text-zinc-400 transition-transform group-open:rotate-90" />
              Skipped Links ({skippedLinksWithStats.length})
            </span>
            <span className="text-xs font-normal text-zinc-500">
              Excluded from monitoring
            </span>
          </summary>

          {skippedLinksWithStats.length === 0 ? (
            <div className="border-t border-zinc-100 px-5 py-4 text-xs text-zinc-500 dark:border-zinc-800">
              No links were skipped in this scan.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 border-t border-zinc-100 dark:divide-zinc-800 dark:border-zinc-800">
              {skippedLinksWithStats.map(({ link, stats }) => (
                <div
                  key={link.id}
                  className="flex flex-col justify-between gap-2 px-5 py-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1 break-all [overflow-wrap:anywhere] font-mono text-xs text-zinc-800 dark:text-zinc-200">
                    {link.normalized_url}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {getSkippedReason(link)}
                    </span>
                    <span className="text-zinc-500">
                      {stats.uniqueVideoCount}{" "}
                      {stats.uniqueVideoCount === 1 ? "video" : "videos"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </details>
      </section>
    </div>
  );
}

export default function ScanReportPage(props: ScanPageProps) {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 dark:bg-zinc-950">
      <SiteHeader />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-5xl px-4 py-16 text-center text-sm text-zinc-500">
              Loading scan report...
            </div>
          }
        >
          <ScanReportContent {...props} />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
