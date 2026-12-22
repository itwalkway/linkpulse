import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, Download } from "lucide-react";
import {
  PriorityFixQueue,
  type ArchivedLinkItem,
  type FixQueueItem,
} from "@/src/components/dashboard/fix-queue";
import { ShareReportButton } from "@/src/components/dashboard/share-button";
import { SyncChannelButton } from "@/src/components/dashboard/sync-button";
import { deduplicateVideoOccurrences } from "@/src/lib/scanner/dedup";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";

interface OccurrenceQueryRow {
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

interface LinkQueryRow {
  id: string;
  normalized_url: string;
  vendor_domain: string;
  link_category: string;
  status: string;
  final_url: string | null;
  status_reason: string | null;
  is_monitored: boolean;
  is_ignored: boolean;
  fixed_at: string | null;
  video_links: OccurrenceQueryRow[];
}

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

async function ChannelDashboardContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const [
    { data: channel, error: channelErr },
    { data: summaryLinks, error: summaryErr },
    { data: rawIssueLinks, error: linksErr },
    { data: activeShareRow },
  ] = await Promise.all([
    supabase
      .from("channels")
      .select("id, title, handle, youtube_channel_id, last_synced_at")
      .eq("id", id)
      .eq("owner_id", user.id)
      .maybeSingle(),
    supabase
      .from("tracked_links")
      .select(
        "id, normalized_url, vendor_domain, status, is_monitored, is_ignored, fixed_at"
      )
      .eq("channel_id", id),
    supabase
      .from("tracked_links")
      .select(
        `
        id,
        normalized_url,
        vendor_domain,
        link_category,
        status,
        final_url,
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
      .eq("channel_id", id)
      .eq("is_monitored", true)
      .eq("is_ignored", false)
      .is("fixed_at", null)
      .in("status", Array.from(ACTIVE_ISSUE_STATUSES)),
    supabase
      .from("channel_share_links")
      .select("id")
      .eq("channel_id", id)
      .is("revoked_at", null)
      .limit(1)
      .maybeSingle(),
  ]);

  if (channelErr) {
    console.error("[dashboard/channels/[id]] failed to load channel:", {
      code: channelErr.code,
      message: channelErr.message,
      details: channelErr.details,
      hint: channelErr.hint,
    });
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
      >
        Unable to load channel ({channelErr.code ?? "DB_ERROR"}). Ensure all
        Supabase migrations (including authenticated table grants) have been
        applied.
      </div>
    );
  }

  if (!channel) {
    notFound();
  }

  if (summaryErr) {
    console.error("[dashboard/channels/[id]] failed to load link summary:", {
      code: summaryErr.code,
      message: summaryErr.message,
      details: summaryErr.details,
      hint: summaryErr.hint,
    });
  }

  if (linksErr) {
    console.error("[dashboard/channels/[id]] failed to load tracked_links:", {
      code: linksErr.code,
      message: linksErr.message,
      details: linksErr.details,
      hint: linksErr.hint,
    });
  }

  const allSummary = (summaryLinks ?? []) as Array<{
    id: string;
    normalized_url: string;
    vendor_domain: string;
    status: string;
    is_monitored: boolean;
    is_ignored: boolean;
    fixed_at: string | null;
  }>;
  const activeIssues = (rawIssueLinks ?? []) as unknown as LinkQueryRow[];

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
  const suspectFailCount = allSummary.filter(
    (l) =>
      l.is_monitored &&
      !l.is_ignored &&
      l.fixed_at === null &&
      l.status === "suspect_fail"
  ).length;
  const fixedCount = allSummary.filter((l) => l.fixed_at !== null).length;

  const archivedLinks: ArchivedLinkItem[] = allSummary
    .filter((l) => l.fixed_at !== null || l.is_ignored)
    .map((l) => ({
      id: l.id,
      normalizedUrl: l.normalized_url,
      vendorDomain: l.vendor_domain,
      status: l.status,
      isFixed: l.fixed_at !== null,
      isIgnored: l.is_ignored,
    }));

  const confirmedBrokenCount = activeIssues.filter(
    (l) => l.status === "confirmed_broken" || l.status === "soft_404"
  ).length;
  const redirectParamCount = activeIssues.filter(
    (l) => l.status === "param_dropped" || l.status === "redirect_changed"
  ).length;
  const specialRotCount = activeIssues.filter(
    (l) => l.status === "special_rot"
  ).length;
  const typoCount = activeIssues.filter(
    (l) => l.status === "format_typo"
  ).length;
  const manualCheckCount = activeIssues.filter(
    (l) => l.status === "needs_manual_check"
  ).length;

  const queueItems: FixQueueItem[] = activeIssues.map((l) => {
    const rawOccurrences = l.video_links
      .filter((vl) => vl.videos !== null)
      .map((vl) => ({
        videoId: vl.videos!.id,
        youtubeVideoId: vl.videos!.youtube_video_id,
        videoTitle: vl.videos!.title || vl.videos!.youtube_video_id,
        viewCount: Number(vl.videos!.view_count ?? 0),
        viewVelocity30d: Number(vl.videos!.view_velocity_30d ?? 0),
        lineNumber: vl.line_number,
        lineSnippet: vl.line_snippet,
      }));

    const stats = deduplicateVideoOccurrences(rawOccurrences);

    return {
      id: l.id,
      normalizedUrl: l.normalized_url,
      vendorDomain: l.vendor_domain,
      linkCategory: l.link_category,
      status: l.status,
      finalUrl: l.final_url,
      statusReason: l.status_reason,
      uniqueVideos: stats.uniqueVideos,
      uniqueVideoCount: stats.uniqueVideoCount,
      totalMentions: stats.totalMentions,
      combinedViews: stats.combinedViews,
      combinedVelocity30d: stats.combinedVelocity30d,
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All channels
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            {(channel.title as string) || (channel.youtube_channel_id as string)}
          </h1>
          {channel.handle ? (
            <p className="text-sm text-zinc-500">{channel.handle as string}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-start gap-2 sm:items-center">
          <a
            href={`/api/channels/${id}/export`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
          <ShareReportButton
            channelId={id}
            hasActiveShareLink={Boolean(activeShareRow)}
          />
          <SyncChannelButton channelId={id} />
        </div>
      </div>

      {/* Overview Header */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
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
          <div className="text-[11px] text-zinc-500">Queued / Pending</div>
          <div className="mt-1 text-xl font-bold text-sky-600">
            {pendingCount}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Confirmed Broken</div>
          <div className="mt-1 text-xl font-bold text-red-600">
            {confirmedBrokenCount}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Suspect Fail</div>
          <div className="mt-1 text-xl font-bold text-rose-600">
            {suspectFailCount}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Redirect / Param</div>
          <div className="mt-1 text-xl font-bold text-amber-600">
            {redirectParamCount}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Special Rot</div>
          <div className="mt-1 text-xl font-bold text-orange-600">
            {specialRotCount}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Formatting Typos</div>
          <div className="mt-1 text-xl font-bold text-purple-600">
            {typoCount}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Manual Check</div>
          <div className="mt-1 text-xl font-bold text-zinc-600 dark:text-zinc-300">
            {manualCheckCount}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Fixed / Saved</div>
          <div className="mt-1 text-xl font-bold text-emerald-600">
            {fixedCount}
          </div>
        </div>
      </div>

      <PriorityFixQueue
        channelId={id}
        items={queueItems}
        archivedLinks={archivedLinks}
      />
    </div>
  );
}

export default function ChannelDashboardPage(props: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-zinc-500">
          Loading channel queue...
        </div>
      }
    >
      <ChannelDashboardContent {...props} />
    </Suspense>
  );
}
