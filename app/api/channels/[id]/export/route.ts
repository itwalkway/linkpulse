import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { buildCsvDocument, sanitizeCsvFilenameSlug } from "@/src/lib/export/csv";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";

const ChannelIdParamSchema = z.string().uuid();

interface ExportOccurrenceRow {
  line_number: number;
  line_snippet: string;
  videos: {
    youtube_video_id: string;
    title: string | null;
    view_count: number;
  } | null;
}

interface ExportLinkRow {
  normalized_url: string;
  vendor_domain: string;
  status: string;
  status_reason: string | null;
  last_checked_at: string | null;
  is_monitored: boolean;
  is_ignored: boolean;
  fixed_at: string | null;
  video_links: ExportOccurrenceRow[];
}

const CSV_HEADERS = [
  "Status",
  "Flagged URL",
  "Reason",
  "Vendor Domain",
  "Video Title",
  "Video URL",
  "Line",
  "Snippet",
  "Views",
  "Last Checked",
  "State",
] as const;

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const parsedId = ChannelIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid channel ID." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: channel, error: chErr } = await supabase
    .from("channels")
    .select("id, title, handle, youtube_channel_id")
    .eq("id", parsedId.data)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (chErr) {
    console.error("[api/channels/export] channel lookup failed:", {
      code: chErr.code,
      message: chErr.message,
    });
    return NextResponse.json(
      { error: "Failed to load channel." },
      { status: 500 }
    );
  }

  if (!channel) {
    return NextResponse.json({ error: "Channel not found." }, { status: 404 });
  }

  const { data: links, error: linksErr } = await supabase
    .from("tracked_links")
    .select(
      `
      normalized_url,
      vendor_domain,
      status,
      status_reason,
      last_checked_at,
      is_monitored,
      is_ignored,
      fixed_at,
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
    .eq("channel_id", parsedId.data)
    .eq("is_monitored", true);

  if (linksErr) {
    console.error("[api/channels/export] tracked_links lookup failed:", {
      code: linksErr.code,
      message: linksErr.message,
    });
    return NextResponse.json(
      { error: "Failed to export channel links." },
      { status: 500 }
    );
  }

  const typedLinks = (links ?? []) as unknown as ExportLinkRow[];
  const rows: Array<Array<unknown>> = [];

  for (const link of typedLinks) {
    const state = link.fixed_at
      ? "Fixed"
      : link.is_ignored
        ? "Ignored"
        : "Active";

    if (link.video_links.length === 0) {
      rows.push([
        link.status,
        link.normalized_url,
        link.status_reason ?? "",
        link.vendor_domain,
        "",
        "",
        "",
        "",
        "",
        link.last_checked_at ?? "",
        state,
      ]);
      continue;
    }

    for (const occ of link.video_links) {
      const vid = occ.videos;
      const videoUrl = vid
        ? `https://www.youtube.com/watch?v=${vid.youtube_video_id}`
        : "";
      rows.push([
        link.status,
        link.normalized_url,
        link.status_reason ?? "",
        link.vendor_domain,
        vid?.title ?? vid?.youtube_video_id ?? "",
        videoUrl,
        occ.line_number,
        occ.line_snippet,
        vid?.view_count ?? 0,
        link.last_checked_at ?? "",
        state,
      ]);
    }
  }

  const csv = buildCsvDocument(CSV_HEADERS, rows);
  const slug = sanitizeCsvFilenameSlug(
    (channel.handle as string | null) ||
      (channel.title as string | null) ||
      (channel.youtube_channel_id as string)
  );

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="linkpulse-${slug}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
