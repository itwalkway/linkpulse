import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { z } from "zod";
import { checkLinksBatch } from "@/src/lib/scanner/checker";
import type { LinkCategory } from "@/src/lib/scanner/extractor";
import { getSupabaseAdmin } from "@/src/lib/supabase/admin";

const CronQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(25),
});

const ALERT_STATUSES = new Set([
  "confirmed_broken",
  "param_dropped",
  "soft_404",
  "special_rot",
]);

function isAuthorizedCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function handleCronMonitor(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const queryParsed = CronQuerySchema.safeParse({
    limit: request.nextUrl.searchParams.get("limit") ?? 25,
  });
  if (!queryParsed.success) {
    return NextResponse.json(
      { error: "Invalid query parameters." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  const nowIso = new Date().toISOString();
  const sevenDaysAgoIso = new Date(
    Date.now() - 7 * 24 * 60 * 60 * 1000
  ).toISOString();

  // Fetch claimed channels
  const { data: channels, error: chErr } = await supabase
    .from("channels")
    .select("id, owner_id, title")
    .not("owner_id", "is", null)
    .limit(50);

  if (chErr) {
    return NextResponse.json(
      { error: "Failed to load monitored channels." },
      { status: 500 }
    );
  }

  const channelList = channels ?? [];
  if (channelList.length === 0) {
    return NextResponse.json({ ok: true, checkedLinks: 0, alertsSent: 0 });
  }

  const channelIds = channelList.map((c) => c.id as string);

  // Fetch due links: suspect_fail ready for 2nd-stage retry OR never checked / stale > 7d
  const { data: dueLinks, error: linkErr } = await supabase
    .from("tracked_links")
    .select(
      "id, channel_id, normalized_url, link_category, status, fail_streak, final_url, last_checked_at, next_recheck_at"
    )
    .in("channel_id", channelIds)
    .eq("is_monitored", true)
    .eq("is_ignored", false)
    .is("fixed_at", null)
    .or(
      `status.eq.pending,and(status.eq.suspect_fail,next_recheck_at.lte.${nowIso}),last_checked_at.is.null,last_checked_at.lte.${sevenDaysAgoIso}`
    )
    .order("last_checked_at", { ascending: true, nullsFirst: true })
    .limit(queryParsed.data.limit);

  if (linkErr) {
    return NextResponse.json(
      { error: "Failed to query due links." },
      { status: 500 }
    );
  }

  const linksToProcess = dueLinks ?? [];
  if (linksToProcess.length === 0) {
    return NextResponse.json({ ok: true, checkedLinks: 0, alertsSent: 0 });
  }

  const results = await checkLinksBatch(
    linksToProcess.map((l) => ({
      url: l.normalized_url as string,
      linkCategory: l.link_category as LinkCategory,
      previousFailStreak: Number(l.fail_streak ?? 0),
      previousFinalUrl: (l.final_url as string | null) ?? null,
    })),
    { concurrency: 5, perDomainDelayMs: 200, timeoutMs: 8000 }
  );

  const newlyAlertableByChannel = new Map<
    string,
    Array<{ id: string; url: string; status: string; reason: string | null }>
  >();

  for (let i = 0; i < linksToProcess.length; i++) {
    const link = linksToProcess[i]!;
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
        last_checked_at: nowIso,
        next_recheck_at: res.nextRecheckAt,
      })
      .eq("id", link.id as string);

    if (ALERT_STATUSES.has(res.status)) {
      const chId = link.channel_id as string;
      const list = newlyAlertableByChannel.get(chId) ?? [];
      list.push({
        id: link.id as string,
        url: link.normalized_url as string,
        status: res.status,
        reason: res.statusReason,
      });
      newlyAlertableByChannel.set(chId, list);
    }
  }

  let alertsSent = 0;
  const resendKey = process.env.RESEND_API_KEY;
  const emailFrom = process.env.EMAIL_FROM || "LinkPulse <alerts@example.com>";
  const resend = resendKey ? new Resend(resendKey) : null;

  if (resend && newlyAlertableByChannel.size > 0) {
    const dayKey = nowIso.slice(0, 10);

    for (const ch of channelList) {
      const chId = ch.id as string;
      const issues = newlyAlertableByChannel.get(chId);
      if (!issues || issues.length === 0) continue;

      const { data: profile } = await supabase
        .from("profiles")
        .select("email, notification_email")
        .eq("id", ch.owner_id as string)
        .maybeSingle();

      const recipient =
        (profile?.notification_email as string | null) ??
        (profile?.email as string | null);
      if (!recipient) continue;

      const dedupKey = `broken:${chId}:${dayKey}:${issues.map((x) => x.id).sort().join(",")}`;
      const { error: dedupErr } = await supabase.from("alert_logs").insert({
        channel_id: chId,
        alert_type: "broken_links",
        dedup_key: dedupKey,
        payload: { count: issues.length },
      });

      if (dedupErr) {
        // Already alerted today for this exact issue set
        continue;
      }

      const lines = issues
        .map((x) => `• [${x.status}] ${x.url}${x.reason ? ` (${x.reason})` : ""}`)
        .join("\n");

      await resend.emails
        .send({
          from: emailFrom,
          to: recipient,
          subject: `LinkPulse Alert: ${issues.length} link issue(s) on ${(ch.title as string) || "your channel"}`,
          text: `LinkPulse detected ${issues.length} link issue(s) during scheduled monitoring:\n\n${lines}\n\nOpen your LinkPulse dashboard to inspect affected videos and YouTube Studio edit links.`,
        })
        .catch(() => undefined);

      alertsSent += 1;
    }
  }

  return NextResponse.json({
    ok: true,
    checkedLinks: linksToProcess.length,
    alertsSent,
  });
}

export async function GET(request: NextRequest) {
  return handleCronMonitor(request);
}

export async function POST(request: NextRequest) {
  return handleCronMonitor(request);
}
