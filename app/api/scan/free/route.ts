import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  extractLinksFromDescription,
  type ExtractedLink,
} from "@/src/lib/scanner/extractor";
import {
  checkLinksBatch,
  type LinkCheckResult,
} from "@/src/lib/scanner/checker";
import {
  syncYouTubeChannel,
  YouTubeSyncError,
} from "@/src/lib/scanner/youtube";
import {
  generateAccessToken,
  hashClientIp,
  sha256Hex,
} from "@/src/lib/security/tokens";
import { isCurrentSessionAdminBypass } from "@/src/lib/auth/admin";
import { getSupabaseAdmin } from "@/src/lib/supabase/admin";

const FreeScanRequestSchema = z.object({
  channelInput: z
    .string()
    .trim()
    .min(2, "Enter a YouTube channel URL, @handle, or UC... ID.")
    .max(200, "Channel input is too long."),
});

const MAX_DAILY_SCANS_PER_IP = 5;
const MAX_CHECKED_LINKS_IN_FREE_SCAN = 30;

const ISSUE_STATUSES = new Set([
  "suspect_fail",
  "confirmed_broken",
  "needs_manual_check",
  "redirect_changed",
  "param_dropped",
  "soft_404",
  "special_rot",
  "format_typo",
]);

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = FreeScanRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid channel input.",
      },
      { status: 400 }
    );
  }

  let supabase;
  try {
    supabase = getSupabaseAdmin();
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Server database configuration error.",
      },
      { status: 500 }
    );
  }

  // 1. Rate-limit by hashed client IP (max 5/day) unless server-session admin bypass applies
  const isAdminBypass = await isCurrentSessionAdminBypass();

  if (!isAdminBypass) {
    const ipHash = hashClientIp(getClientIp(request));
    const today = new Date().toISOString().slice(0, 10);

    const { data: rateRow, error: rateReadErr } = await supabase
      .from("scan_rate_limits")
      .select("count")
      .eq("ip_hash", ipHash)
      .eq("window_date", today)
      .maybeSingle();

    if (rateReadErr) {
      console.error("[scan/free] rate limit read failed:", {
        code: rateReadErr.code,
        message: rateReadErr.message,
        details: rateReadErr.details,
        hint: rateReadErr.hint,
      });
      return NextResponse.json(
        {
          error: "Failed to verify rate limit.",
          code: rateReadErr.code ?? "RATE_LIMIT_READ_ERROR",
        },
        { status: 500 }
      );
    }

    const currentCount = rateRow?.count ?? 0;
    if (currentCount >= MAX_DAILY_SCANS_PER_IP) {
      return NextResponse.json(
        {
          error:
            "Daily free scan limit reached (5 scans per day). Sign in to monitor channels automatically.",
        },
        { status: 429 }
      );
    }

    const { error: rateUpsertErr } = await supabase
      .from("scan_rate_limits")
      .upsert(
        {
          ip_hash: ipHash,
          window_date: today,
          count: currentCount + 1,
        },
        { onConflict: "ip_hash,window_date" }
      );

    if (rateUpsertErr) {
      console.error("[scan/free] rate limit upsert failed:", {
        code: rateUpsertErr.code,
        message: rateUpsertErr.message,
        details: rateUpsertErr.details,
        hint: rateUpsertErr.hint,
      });
    }
  }

  // 2. Sync YouTube channel + representative 50-video mix (no search.list)
  let syncResult;
  try {
    syncResult = await syncYouTubeChannel(parsed.data.channelInput, {
      maxVideos: 50,
      samplingMode: "representative",
      fetchWindow: 250,
    });
  } catch (err) {
    if (err instanceof YouTubeSyncError) {
      const status =
        err.code === "INVALID_CHANNEL_INPUT"
          ? 400
          : err.code === "CHANNEL_NOT_FOUND"
            ? 404
            : err.code === "QUOTA_EXCEEDED"
              ? 429
              : 502;
      return NextResponse.json({ error: err.message }, { status });
    }
    return NextResponse.json(
      { error: "Failed to fetch channel from YouTube." },
      { status: 500 }
    );
  }

  // 3. Create anonymous trial channel row & access token
  const accessToken = generateAccessToken();
  const accessTokenHash = sha256Hex(accessToken);
  const nowIso = new Date().toISOString();

  const { data: channelRow, error: channelErr } = await supabase
    .from("channels")
    .insert({
      owner_id: null,
      youtube_channel_id: syncResult.channel.youtubeChannelId,
      handle: syncResult.channel.handle,
      title: syncResult.channel.title,
      thumbnail_url: syncResult.channel.thumbnailUrl,
      is_anonymous_trial: true,
      claim_token_hash: accessTokenHash,
      last_synced_at: nowIso,
    })
    .select("id")
    .single();

  if (channelErr || !channelRow) {
    return NextResponse.json(
      { error: "Failed to create scan channel record." },
      { status: 500 }
    );
  }

  const channelId = channelRow.id as string;

  // 4. Upsert videos
  const videoPayloads = syncResult.videos.map((v) => ({
    channel_id: channelId,
    youtube_video_id: v.youtubeVideoId,
    title: v.title,
    description: v.description,
    published_at: v.publishedAt,
    view_count: v.viewCount,
    previous_view_count: v.viewCount,
    view_snapshot_at: nowIso,
    view_velocity_30d: 0,
    last_synced_at: nowIso,
  }));

  let insertedVideos: Array<{ id: string; youtube_video_id: string }> = [];
  if (videoPayloads.length > 0) {
    const { data: vRows, error: vErr } = await supabase
      .from("videos")
      .upsert(videoPayloads, { onConflict: "channel_id,youtube_video_id" })
      .select("id, youtube_video_id");

    if (vErr) {
      return NextResponse.json(
        { error: "Failed to save video metadata." },
        { status: 500 }
      );
    }
    insertedVideos = (vRows ?? []) as Array<{
      id: string;
      youtube_video_id: string;
    }>;
  }

  const videoIdByYtId = new Map(
    insertedVideos.map((v) => [v.youtube_video_id, v.id])
  );

  // 5. Extract & deduplicate links across videos
  const uniqueLinks = new Map<string, ExtractedLink>();
  const occurrences: Array<{
    videoId: string;
    normalizedUrl: string;
    rawUrl: string;
    lineNumber: number;
    lineSnippet: string;
  }> = [];

  for (const video of syncResult.videos) {
    const dbVideoId = videoIdByYtId.get(video.youtubeVideoId);
    if (!dbVideoId) continue;

    const extracted = extractLinksFromDescription(video.description);
    for (const item of extracted) {
      if (!uniqueLinks.has(item.normalizedUrl)) {
        uniqueLinks.set(item.normalizedUrl, item);
      }
      occurrences.push({
        videoId: dbVideoId,
        normalizedUrl: item.normalizedUrl,
        rawUrl: item.rawUrl,
        lineNumber: item.lineNumber,
        lineSnippet: item.lineSnippet,
      });
    }
  }

  // 6. Insert tracked_links
  const linkPayloads = Array.from(uniqueLinks.values()).map((link) => ({
    channel_id: channelId,
    normalized_url: link.normalizedUrl,
    vendor_domain: link.vendorDomain,
    link_category: link.linkCategory,
    is_monitored: link.isMonitored,
    is_ignored: false,
    status: link.hasFormatTypo ? "format_typo" : "pending",
    original_params: link.originalParams,
    status_reason: link.typoReason,
  }));

  let insertedLinks: Array<{ id: string; normalized_url: string }> = [];
  if (linkPayloads.length > 0) {
    const { data: lRows, error: lErr } = await supabase
      .from("tracked_links")
      .upsert(linkPayloads, { onConflict: "channel_id,normalized_url" })
      .select("id, normalized_url");

    if (lErr) {
      return NextResponse.json(
        { error: "Failed to save extracted links." },
        { status: 500 }
      );
    }
    insertedLinks = (lRows ?? []) as Array<{
      id: string;
      normalized_url: string;
    }>;
  }

  const linkIdByNormUrl = new Map(
    insertedLinks.map((l) => [l.normalized_url, l.id])
  );

  // 7. Insert video_links occurrences
  if (occurrences.length > 0) {
    const seenOcc = new Set<string>();
    const vlPayloads: Array<{
      video_id: string;
      link_id: string;
      raw_url: string;
      line_number: number;
      line_snippet: string;
    }> = [];

    for (const occ of occurrences) {
      const linkId = linkIdByNormUrl.get(occ.normalizedUrl);
      if (!linkId) continue;
      const dedup = `${occ.videoId}:${linkId}:${occ.lineNumber}`;
      if (seenOcc.has(dedup)) continue;
      seenOcc.add(dedup);
      vlPayloads.push({
        video_id: occ.videoId,
        link_id: linkId,
        raw_url: occ.rawUrl,
        line_number: occ.lineNumber,
        line_snippet: occ.lineSnippet,
      });
    }

    if (vlPayloads.length > 0) {
      await supabase
        .from("video_links")
        .upsert(vlPayloads, { onConflict: "video_id,link_id,line_number" });
    }
  }

  // 8. Run bounded checker pass on first ~30 unique monitored links
  const monitoredLinks = Array.from(uniqueLinks.values()).filter(
    (l) => l.isMonitored && !l.hasFormatTypo
  );
  const linksToCheck = monitoredLinks.slice(0, MAX_CHECKED_LINKS_IN_FREE_SCAN);

  let checkResults: LinkCheckResult[] = [];
  if (linksToCheck.length > 0) {
    checkResults = await checkLinksBatch(
      linksToCheck.map((l) => ({
        url: l.normalizedUrl,
        linkCategory: l.linkCategory,
        previousFailStreak: 0,
        hasFormatTypo: l.hasFormatTypo,
        typoReason: l.typoReason,
      })),
      {
        concurrency: 5,
        perDomainDelayMs: 650,
        timeoutMs: 12_000,
      }
    );
  }

  let issuesFound = Array.from(uniqueLinks.values()).filter(
    (l) => l.hasFormatTypo
  ).length;

  const checkedAtIso = new Date().toISOString();
  for (let i = 0; i < linksToCheck.length; i++) {
    const link = linksToCheck[i]!;
    const result = checkResults[i];
    const linkId = linkIdByNormUrl.get(link.normalizedUrl);
    if (!result || !linkId) continue;

    if (ISSUE_STATUSES.has(result.status)) {
      issuesFound += 1;
    }

    await supabase
      .from("tracked_links")
      .update({
        status: result.status,
        http_status: result.httpStatus,
        final_url: result.finalUrl,
        redirect_chain: result.redirectChain,
        original_params:
          result.originalParams.length > 0
            ? result.originalParams
            : link.originalParams,
        dropped_params: result.droppedParams,
        fail_streak: result.failStreak,
        status_reason: result.statusReason,
        last_checked_at: checkedAtIso,
        next_recheck_at: result.nextRecheckAt,
      })
      .eq("id", linkId);
  }

  // 9. Create completed scan_job
  const { data: jobRow, error: jobErr } = await supabase
    .from("scan_jobs")
    .insert({
      channel_id: channelId,
      status: "completed",
      videos_scanned: syncResult.videos.length,
      links_found: uniqueLinks.size,
      issues_found: issuesFound,
      access_token_hash: accessTokenHash,
      completed_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (jobErr || !jobRow) {
    return NextResponse.json(
      { error: "Failed to record scan job." },
      { status: 500 }
    );
  }

  const jobId = jobRow.id as string;
  const scanUrl = `/scan/${jobId}?t=${encodeURIComponent(accessToken)}`;

  return NextResponse.json({ jobId, scanUrl }, { status: 201 });
}
