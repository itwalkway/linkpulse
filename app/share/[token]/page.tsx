import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Link2,
} from "lucide-react";
import { SiteFooter, SiteHeader } from "@/src/components/site-shell";
import { sortFixQueueItems } from "@/src/lib/dashboard/queue-sort";
import { deduplicateVideoOccurrences } from "@/src/lib/scanner/dedup";
import { sha256Hex } from "@/src/lib/security/tokens";
import { getSupabaseAdmin } from "@/src/lib/supabase/admin";

export const metadata: Metadata = {
  title: "Shared Channel Link Report",
  robots: {
    index: false,
    follow: false,
  },
};

const ACTIVE_ISSUE_STATUSES = new Set([
  "confirmed_broken",
  "suspect_fail",
  "param_dropped",
  "redirect_changed",
  "soft_404",
  "special_rot",
  "format_typo",
  "needs_manual_check",
]);

const STATUS_BADGES: Record<string, { label: string; className: string }> = {
  confirmed_broken: {
    label: "Confirmed Broken",
    className:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900",
  },
  suspect_fail: {
    label: "Suspect Fail (Retrying)",
    className:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900",
  },
  soft_404: {
    label: "Soft-404",
    className:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900",
  },
  param_dropped: {
    label: "Param Dropped",
    className:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900",
  },
  redirect_changed: {
    label: "Redirect Changed",
    className:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900",
  },
  special_rot: {
    label: "Special Rot",
    className:
      "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-900",
  },
  format_typo: {
    label: "Formatting Typo",
    className:
      "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-900",
  },
  needs_manual_check: {
    label: "Needs Manual Check",
    className:
      "bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
  },
};

interface ShareOccurrenceRow {
  line_number: number;
  line_snippet: string;
  videos: {
    id: string;
    youtube_video_id: string;
    title: string | null;
    view_count: number;
    view_velocity_30d: number;
  } | null;
}

interface ShareLinkRow {
  id: string;
  normalized_url: string;
  vendor_domain: string;
  status: string;
  status_reason: string | null;
  is_monitored: boolean;
  is_ignored: boolean;
  fixed_at: string | null;
  video_links: ShareOccurrenceRow[];
}

const TOKEN_FORMAT_REGEX = /^[A-Za-z0-9_-]{20,64}$/;

async function ShareReportContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;

  if (!TOKEN_FORMAT_REGEX.test(token)) {
    notFound();
  }

  const supabase = getSupabaseAdmin();
  const tokenHash = sha256Hex(token);

  const { data: shareRow, error: shareErr } = await supabase
    .from("channel_share_links")
    .select("channel_id")
    .eq("token_hash", tokenHash)
    .is("revoked_at", null)
    .maybeSingle();

  if (shareErr || !shareRow) {
    notFound();
  }

  const channelId = shareRow.channel_id as string;

  const [{ data: channel }, { data: summaryLinks }, { data: rawIssueLinks }] =
    await Promise.all([
      supabase
        .from("channels")
        .select("title, handle, youtube_channel_id, last_synced_at")
        .eq("id", channelId)
        .maybeSingle(),
      supabase
        .from("tracked_links")
        .select("status, is_monitored, is_ignored, fixed_at")
        .eq("channel_id", channelId),
      supabase
        .from("tracked_links")
        .select(
          `
          id,
          normalized_url,
          vendor_domain,
          status,
          status_reason,
          is_monitored,
          is_ignored,
          fixed_at,
          video_links (
            line_number,
            line_snippet,
            videos (
              id,
              youtube_video_id,
              title,
              view_count,
              view_velocity_30d
            )
          )
        `
        )
        .eq("channel_id", channelId)
        .eq("is_monitored", true)
        .eq("is_ignored", false)
        .is("fixed_at", null)
        .in("status", Array.from(ACTIVE_ISSUE_STATUSES)),
    ]);

  if (!channel) {
    notFound();
  }

  const allSummary = (summaryLinks ?? []) as Array<{
    status: string;
    is_monitored: boolean;
    is_ignored: boolean;
    fixed_at: string | null;
  }>;

  const monitoredCount = allSummary.filter((l) => l.is_monitored).length;
  const healthyCount = allSummary.filter(
    (l) =>
      l.is_monitored &&
      !l.is_ignored &&
      l.fixed_at === null &&
      l.status === "healthy"
  ).length;
  const pendingCount = allSummary.filter(
    (l) =>
      l.is_monitored &&
      !l.is_ignored &&
      l.fixed_at === null &&
      l.status === "pending"
  ).length;
  const brokenCount = allSummary.filter(
    (l) =>
      l.is_monitored &&
      !l.is_ignored &&
      l.fixed_at === null &&
      (l.status === "confirmed_broken" ||
        l.status === "suspect_fail" ||
        l.status === "soft_404")
  ).length;

  const activeIssues = (rawIssueLinks ?? []) as unknown as ShareLinkRow[];
  const queueItems = sortFixQueueItems(
    activeIssues.map((l) => {
      const stats = deduplicateVideoOccurrences(
        l.video_links
          .filter((vl) => vl.videos !== null)
          .map((vl) => ({
            videoId: vl.videos!.id,
            youtubeVideoId: vl.videos!.youtube_video_id,
            videoTitle: vl.videos!.title || vl.videos!.youtube_video_id,
            viewCount: Number(vl.videos!.view_count ?? 0),
            viewVelocity30d: Number(vl.videos!.view_velocity_30d ?? 0),
            lineNumber: vl.line_number,
            lineSnippet: vl.line_snippet,
          }))
      );

      return {
        id: l.id,
        normalizedUrl: l.normalized_url,
        vendorDomain: l.vendor_domain,
        status: l.status,
        statusReason: l.status_reason,
        uniqueVideos: stats.uniqueVideos,
        uniqueVideoCount: stats.uniqueVideoCount,
        totalMentions: stats.totalMentions,
        combinedViews: stats.combinedViews,
        combinedVelocity30d: stats.combinedVelocity30d,
      };
    }),
    "views"
  );

  const lastSynced = channel.last_synced_at
    ? new Date(channel.last_synced_at as string).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "Not yet synced";

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-10 sm:px-6">
      <div className="flex flex-col justify-between gap-3 border-b border-zinc-200 pb-6 sm:flex-row sm:items-end dark:border-zinc-800">
        <div>
          <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            Read-Only Shared Report
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">
            {(channel.title as string) || (channel.youtube_channel_id as string)}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {channel.handle ? `${channel.handle as string} · ` : ""}
            Last synced: {lastSynced}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Monitored Links</div>
          <div className="mt-1 text-xl font-bold">{monitoredCount}</div>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Healthy</div>
          <div className="mt-1 text-xl font-bold text-emerald-600">
            {healthyCount}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Broken / Retrying</div>
          <div className="mt-1 text-xl font-bold text-red-600">
            {brokenCount}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Queued / Pending</div>
          <div className="mt-1 text-xl font-bold text-sky-600">
            {pendingCount}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">
          Active Priority Fix Queue ({queueItems.length})
        </h2>

        {queueItems.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-10 text-center dark:border-emerald-900 dark:bg-emerald-950/20">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
            <h3 className="mt-3 text-base font-semibold">
              All monitored links look healthy
            </h3>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              No active issues in this channel&apos;s fix queue.
            </p>
          </div>
        ) : (
          queueItems.map((item) => {
            const badge =
              STATUS_BADGES[item.status] ?? STATUS_BADGES.needs_manual_check!;
            return (
              <div
                key={item.id}
                className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="space-y-1.5 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
                    >
                      <AlertTriangle className="h-3 w-3" />
                      {badge.label}
                    </span>
                    <span className="text-xs font-medium text-zinc-500">
                      {item.uniqueVideoCount}{" "}
                      {item.uniqueVideoCount === 1 ? "video" : "videos"}
                      {item.totalMentions > item.uniqueVideoCount
                        ? ` (${item.totalMentions} mentions)`
                        : ""}{" "}
                      • ~{item.combinedViews.toLocaleString()} views
                    </span>
                  </div>
                  <div className="flex min-w-0 items-start gap-1.5 font-mono text-sm text-zinc-950 dark:text-zinc-50">
                    <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                    <span className="min-w-0 break-all [overflow-wrap:anywhere]">
                      {item.normalizedUrl}
                    </span>
                  </div>
                  {item.statusReason ? (
                    <p className="text-xs text-zinc-500">{item.statusReason}</p>
                  ) : null}
                </div>

                <div className="divide-y divide-zinc-100 border-t border-zinc-100 bg-zinc-50/70 dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950/50">
                  {item.uniqueVideos.map((video) => (
                    <div
                      key={video.youtubeVideoId}
                      className="flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 text-sm font-medium">
                          <span className="truncate">{video.videoTitle}</span>
                          <span className="shrink-0 text-xs font-normal text-zinc-500">
                            {video.viewCount.toLocaleString()} views
                          </span>
                        </div>
                        {video.mentions.map((m, idx) => (
                          <p
                            key={`${video.youtubeVideoId}-${m.lineNumber}-${idx}`}
                            className="break-all [overflow-wrap:anywhere] font-mono text-xs text-zinc-500"
                          >
                            Line {m.lineNumber}: {m.lineSnippet}
                          </p>
                        ))}
                      </div>
                      <a
                        href={`https://www.youtube.com/watch?v=${video.youtubeVideoId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 sm:self-center dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                      >
                        Watch Video
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </main>
  );
}

export default function ShareReportPage(props: {
  params: Promise<{ token: string }>;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <SiteHeader />
      <Suspense
        fallback={
          <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 text-center text-sm text-zinc-500">
            Loading shared report...
          </main>
        }
      >
        <ShareReportContent {...props} />
      </Suspense>
      <SiteFooter />
    </div>
  );
}
