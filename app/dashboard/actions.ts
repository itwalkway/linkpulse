"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { checkLinksBatch } from "@/src/lib/scanner/checker";
import {
  extractLinksFromDescription,
  type ExtractedLink,
} from "@/src/lib/scanner/extractor";
import { prioritizeLinksForCheck } from "@/src/lib/scanner/prioritize";
import {
  syncYouTubeChannel,
  YouTubeSyncError,
} from "@/src/lib/scanner/youtube";
import { isAdminBypassUser } from "@/src/lib/auth/admin";
import { generateShareToken, sha256Hex } from "@/src/lib/security/tokens";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";

const SYNC_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes

export interface DashboardActionResult {
  ok: boolean;
  error?: string;
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/auth/login");
}

export async function markLinkFixedAction(
  linkId: string,
  channelId: string
): Promise<DashboardActionResult> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Unauthorized" };

  const { error } = await supabase
    .from("tracked_links")
    .update({
      fixed_at: new Date().toISOString(),
      status: "healthy",
      fail_streak: 0,
      next_recheck_at: null,
    })
    .eq("id", linkId)
    .eq("channel_id", channelId);

  if (error) {
    console.error("[dashboard/actions] markLinkFixed failed:", {
      code: error.code,
      message: error.message,
    });
    return { ok: false, error: "Failed to mark link as fixed." };
  }

  revalidatePath(`/dashboard/channels/${channelId}`);
  return { ok: true };
}

export async function ignoreLinkAction(
  linkId: string,
  channelId: string
): Promise<DashboardActionResult> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Unauthorized" };

  const { error } = await supabase
    .from("tracked_links")
    .update({
      is_ignored: true,
      next_recheck_at: null,
    })
    .eq("id", linkId)
    .eq("channel_id", channelId);

  if (error) {
    console.error("[dashboard/actions] ignoreLink failed:", {
      code: error.code,
      message: error.message,
    });
    return { ok: false, error: "Failed to ignore link." };
  }

  revalidatePath(`/dashboard/channels/${channelId}`);
  return { ok: true };
}

export async function whitelistDomainAction(
  channelId: string,
  vendorDomain: string
): Promise<DashboardActionResult> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Unauthorized" };

  // Only mute noisy manual-check / redirect-change alerts for this domain;
  // keep real 404/broken/param-drop monitoring active.
  const { error } = await supabase
    .from("tracked_links")
    .update({
      is_ignored: true,
      next_recheck_at: null,
    })
    .eq("channel_id", channelId)
    .eq("vendor_domain", vendorDomain)
    .in("status", ["needs_manual_check", "redirect_changed"]);

  if (error) {
    console.error("[dashboard/actions] whitelistDomain failed:", {
      code: error.code,
      message: error.message,
    });
    return { ok: false, error: "Failed to mute domain alerts." };
  }

  revalidatePath(`/dashboard/channels/${channelId}`);
  return { ok: true };
}

export async function restoreLinkAction(
  linkId: string,
  channelId: string
): Promise<DashboardActionResult> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Unauthorized" };

  const { error } = await supabase
    .from("tracked_links")
    .update({
      fixed_at: null,
      is_ignored: false,
      is_monitored: true,
    })
    .eq("id", linkId)
    .eq("channel_id", channelId);

  if (error) {
    console.error("[dashboard/actions] restoreLink failed:", {
      code: error.code,
      message: error.message,
    });
    return { ok: false, error: "Failed to restore link." };
  }

  revalidatePath(`/dashboard/channels/${channelId}`);
  return { ok: true };
}

export async function syncChannelNowAction(
  channelId: string
): Promise<{ ok: boolean; message: string }> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Unauthorized" };
  }

  const { data: channel, error: chErr } = await supabase
    .from("channels")
    .select("id, youtube_channel_id, last_synced_at")
    .eq("id", channelId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (chErr || !channel) {
    return { ok: false, message: "Channel not found." };
  }

  const isAdminBypass = isAdminBypassUser(user);

  if (!isAdminBypass && channel.last_synced_at) {
    const elapsed =
      Date.now() - new Date(channel.last_synced_at as string).getTime();
    if (elapsed < SYNC_COOLDOWN_MS) {
      const minsLeft = Math.ceil((SYNC_COOLDOWN_MS - elapsed) / 60_000);
      return {
        ok: false,
        message: `Sync cooldown active. Try again in ${minsLeft} min.`,
      };
    }
  }

  let syncResult;
  try {
    syncResult = await syncYouTubeChannel(channel.youtube_channel_id as string, {
      maxVideos: 50,
    });
  } catch (err) {
    if (err instanceof YouTubeSyncError) {
      return { ok: false, message: err.message };
    }
    return { ok: false, message: "Failed to sync channel from YouTube." };
  }

  const { data: existingVideos } = await supabase
    .from("videos")
    .select("youtube_video_id, view_count")
    .eq("channel_id", channelId);

  const prevViewsMap = new Map(
    (existingVideos ?? []).map((v) => [
      v.youtube_video_id as string,
      Number(v.view_count ?? 0),
    ])
  );

  const nowIso = new Date().toISOString();
  const videoPayloads = syncResult.videos.map((v) => {
    const prev = prevViewsMap.get(v.youtubeVideoId) ?? v.viewCount;
    const delta = Math.max(0, v.viewCount - prev);
    return {
      channel_id: channelId,
      youtube_video_id: v.youtubeVideoId,
      title: v.title,
      description: v.description,
      published_at: v.publishedAt,
      previous_view_count: prev,
      view_count: v.viewCount,
      view_snapshot_at: nowIso,
      view_velocity_30d: delta,
      last_synced_at: nowIso,
    };
  });

  if (videoPayloads.length > 0) {
    await supabase
      .from("videos")
      .upsert(videoPayloads, { onConflict: "channel_id,youtube_video_id" });
  }

  const { data: dbVideos } = await supabase
    .from("videos")
    .select("id, youtube_video_id")
    .eq("channel_id", channelId);

  const videoIdByYt = new Map(
    (dbVideos ?? []).map((v) => [v.youtube_video_id as string, v.id as string])
  );

  const uniqueLinks = new Map<string, ExtractedLink>();
  const occurrences: Array<{
    videoId: string;
    normalizedUrl: string;
    rawUrl: string;
    lineNumber: number;
    lineSnippet: string;
  }> = [];

  for (const video of syncResult.videos) {
    const dbVid = videoIdByYt.get(video.youtubeVideoId);
    if (!dbVid) continue;
    for (const item of extractLinksFromDescription(video.description)) {
      if (!uniqueLinks.has(item.normalizedUrl)) {
        uniqueLinks.set(item.normalizedUrl, item);
      }
      occurrences.push({
        videoId: dbVid,
        normalizedUrl: item.normalizedUrl,
        rawUrl: item.rawUrl,
        lineNumber: item.lineNumber,
        lineSnippet: item.lineSnippet,
      });
    }
  }

  if (uniqueLinks.size > 0) {
    const { data: existingLinks } = await supabase
      .from("tracked_links")
      .select("normalized_url")
      .eq("channel_id", channelId);

    const existingSet = new Set(
      (existingLinks ?? []).map((l) => l.normalized_url as string)
    );

    const newPayloads = Array.from(uniqueLinks.values())
      .filter((l) => !existingSet.has(l.normalizedUrl))
      .map((l) => ({
        channel_id: channelId,
        normalized_url: l.normalizedUrl,
        vendor_domain: l.vendorDomain,
        link_category: l.linkCategory,
        is_monitored: l.isMonitored,
        is_ignored: false,
        status: l.hasFormatTypo ? "format_typo" : "pending",
        original_params: l.originalParams,
        status_reason: l.typoReason,
      }));

    if (newPayloads.length > 0) {
      await supabase
        .from("tracked_links")
        .upsert(newPayloads, { onConflict: "channel_id,normalized_url" });
    }
  }

  const { data: allLinks } = await supabase
    .from("tracked_links")
    .select(
      "id, normalized_url, link_category, fail_streak, final_url, status, is_monitored, is_ignored, fixed_at, last_checked_at, next_recheck_at"
    )
    .eq("channel_id", channelId);

  const linkIdByNorm = new Map(
    (allLinks ?? []).map((l) => [l.normalized_url as string, l.id as string])
  );

  if (occurrences.length > 0) {
    const seen = new Set<string>();
    const vlRows = occurrences
      .map((o) => {
        const lid = linkIdByNorm.get(o.normalizedUrl);
        if (!lid) return null;
        const key = `${o.videoId}:${lid}:${o.lineNumber}`;
        if (seen.has(key)) return null;
        seen.add(key);
        return {
          video_id: o.videoId,
          link_id: lid,
          raw_url: o.rawUrl,
          line_number: o.lineNumber,
          line_snippet: o.lineSnippet,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    if (vlRows.length > 0) {
      await supabase
        .from("video_links")
        .upsert(vlRows, { onConflict: "video_id,link_id,line_number" });
    }
  }

  const typedLinks = (allLinks ?? []) as Array<{
    id: string;
    normalized_url: string;
    link_category: string;
    fail_streak: number | null;
    final_url: string | null;
    status: string;
    is_monitored: boolean;
    is_ignored: boolean;
    fixed_at: string | null;
    last_checked_at: string | null;
    next_recheck_at: string | null;
  }>;

  const {
    batch: toCheck,
    remainingPendingAfterBatch,
    waitingRetryCount,
  } = prioritizeLinksForCheck(typedLinks, 30);

  if (toCheck.length > 0) {
    const results = await checkLinksBatch(
      toCheck.map((l) => ({
        url: l.normalized_url,
        linkCategory: l.link_category as ExtractedLink["linkCategory"],
        previousFailStreak: Number(l.fail_streak ?? 0),
        previousFinalUrl: l.final_url ?? null,
      })),
      { concurrency: 5, perDomainDelayMs: 650, timeoutMs: 12_000 }
    );

    const checkedAt = new Date().toISOString();
    for (let i = 0; i < toCheck.length; i++) {
      const link = toCheck[i]!;
      const res = results[i];
      if (!res) continue;

      await supabase
        .from("tracked_links")
        .update({
          status: res.status,
          http_status: res.httpStatus,
          final_url: res.finalUrl,
          redirect_chain: res.redirectChain,
          dropped_params: res.droppedParams,
          fail_streak: res.failStreak,
          status_reason: res.statusReason,
          last_checked_at: checkedAt,
          next_recheck_at: res.nextRecheckAt,
        })
        .eq("id", link.id);
    }
  }

  await supabase
    .from("channels")
    .update({
      title: syncResult.channel.title,
      handle: syncResult.channel.handle,
      thumbnail_url: syncResult.channel.thumbnailUrl,
      last_synced_at: nowIso,
    })
    .eq("id", channelId);

  revalidatePath(`/dashboard/channels/${channelId}`);

  const retryNote =
    waitingRetryCount > 0
      ? ` ${waitingRetryCount} suspect ${waitingRetryCount === 1 ? "link" : "links"} waiting for retry window.`
      : "";

  if (remainingPendingAfterBatch > 0) {
    return {
      ok: true,
      message: `Checked ${toCheck.length} ${toCheck.length === 1 ? "link" : "links"}. ${remainingPendingAfterBatch} still queued — click Sync Now again to continue.${retryNote}`,
    };
  }

  return {
    ok: true,
    message:
      toCheck.length > 0
        ? `Channel synced and all due monitored links checked (${toCheck.length} checked).${retryNote}`
        : `Channel synced and all due monitored links checked.${retryNote}`,
  };
}

const SettingsSchema = z.object({
  notificationEmail: z.string().trim().email("Enter a valid email address."),
  weeklyDigestEnabled: z.boolean(),
});

export async function updateProfileSettingsAction(
  notificationEmail: string,
  weeklyDigestEnabled: boolean
): Promise<{ ok: boolean; message: string }> {
  const parsed = SettingsSchema.safeParse({
    notificationEmail,
    weeklyDigestEnabled,
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid settings.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Unauthorized" };

  const { error } = await supabase
    .from("profiles")
    .update({
      notification_email: parsed.data.notificationEmail,
      weekly_digest_enabled: parsed.data.weeklyDigestEnabled,
    })
    .eq("id", user.id);

  if (error) {
    return { ok: false, message: "Failed to save settings." };
  }

  revalidatePath("/dashboard/settings");
  return { ok: true, message: "Settings saved." };
}

export async function deleteChannelAction(channelId: string) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  await supabase
    .from("channels")
    .delete()
    .eq("id", channelId)
    .eq("owner_id", user.id);

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/settings");
  redirect("/dashboard");
}

export async function createOrRotateShareLinkAction(channelId: string): Promise<{
  ok: boolean;
  shareUrl?: string;
  error?: string;
}> {
  const parsedId = z.string().uuid().safeParse(channelId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid channel ID." };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Unauthorized" };

  const { data: channel, error: chErr } = await supabase
    .from("channels")
    .select("id")
    .eq("id", parsedId.data)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (chErr || !channel) {
    return { ok: false, error: "Channel not found." };
  }

  const nowIso = new Date().toISOString();
  const { error: revokeErr } = await supabase
    .from("channel_share_links")
    .update({ revoked_at: nowIso })
    .eq("channel_id", parsedId.data)
    .is("revoked_at", null);

  if (revokeErr) {
    console.error("[dashboard/actions] revoke previous share link failed:", {
      code: revokeErr.code,
      message: revokeErr.message,
    });
    if (revokeErr.code === "42P01" || revokeErr.code === "PGRST205") {
      return {
        ok: false,
        error:
          "Share links table not found. Run supabase/migrations/0005_channel_share_links.sql in Supabase SQL Editor.",
      };
    }
    return { ok: false, error: "Failed to rotate existing share link." };
  }

  const rawToken = generateShareToken();
  const tokenHash = sha256Hex(rawToken);

  const { error: insertErr } = await supabase
    .from("channel_share_links")
    .insert({
      channel_id: parsedId.data,
      token_hash: tokenHash,
      created_by: user.id,
    });

  if (insertErr) {
    console.error("[dashboard/actions] insert share link failed:", {
      code: insertErr.code,
      message: insertErr.message,
    });
    if (insertErr.code === "42P01" || insertErr.code === "PGRST205") {
      return {
        ok: false,
        error:
          "Share links table not found. Run supabase/migrations/0005_channel_share_links.sql in Supabase SQL Editor.",
      };
    }
    return { ok: false, error: "Failed to create share link." };
  }

  revalidatePath(`/dashboard/channels/${parsedId.data}`);
  return { ok: true, shareUrl: `/share/${rawToken}` };
}

export async function revokeShareLinkAction(
  channelId: string
): Promise<DashboardActionResult> {
  const parsedId = z.string().uuid().safeParse(channelId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid channel ID." };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Unauthorized" };

  const { error } = await supabase
    .from("channel_share_links")
    .update({ revoked_at: new Date().toISOString() })
    .eq("channel_id", parsedId.data)
    .is("revoked_at", null);

  if (error) {
    console.error("[dashboard/actions] revokeShareLink failed:", {
      code: error.code,
      message: error.message,
    });
    return { ok: false, error: "Failed to revoke share link." };
  }

  revalidatePath(`/dashboard/channels/${parsedId.data}`);
  return { ok: true };
}
