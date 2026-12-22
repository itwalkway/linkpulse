import { z } from "zod";

const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3";

export type YouTubeErrorCode =
  | "MISSING_API_KEY"
  | "INVALID_CHANNEL_INPUT"
  | "CHANNEL_NOT_FOUND"
  | "QUOTA_EXCEEDED"
  | "API_ERROR";

export class YouTubeSyncError extends Error {
  readonly code: YouTubeErrorCode;
  readonly status?: number;

  constructor(code: YouTubeErrorCode, message: string, status?: number) {
    super(message);
    this.name = "YouTubeSyncError";
    this.code = code;
    this.status = status;
  }
}

export type ParsedChannelIdentifier =
  | { kind: "id"; value: string }
  | { kind: "handle"; value: string }
  | { kind: "username"; value: string };

export interface SyncedChannelInfo {
  youtubeChannelId: string;
  handle: string | null;
  title: string;
  thumbnailUrl: string | null;
  uploadsPlaylistId: string;
}

export interface SyncedVideo {
  youtubeVideoId: string;
  title: string;
  description: string;
  publishedAt: string | null;
  viewCount: number;
}

export interface SyncChannelResult {
  channel: SyncedChannelInfo;
  videos: SyncedVideo[];
}

const ChannelListResponseSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z.object({
          title: z.string().default(""),
          customUrl: z.string().optional(),
          thumbnails: z
            .object({
              high: z.object({ url: z.string() }).optional(),
              medium: z.object({ url: z.string() }).optional(),
              default: z.object({ url: z.string() }).optional(),
            })
            .optional(),
        }),
        contentDetails: z.object({
          relatedPlaylists: z.object({
            uploads: z.string(),
          }),
        }),
      })
    )
    .optional(),
});

const PlaylistItemsResponseSchema = z.object({
  nextPageToken: z.string().optional(),
  items: z
    .array(
      z.object({
        contentDetails: z
          .object({
            videoId: z.string(),
          })
          .optional(),
        snippet: z
          .object({
            resourceId: z
              .object({
                videoId: z.string().optional(),
              })
              .optional(),
          })
          .optional(),
      })
    )
    .optional(),
});

const VideosListResponseSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z
          .object({
            title: z.string().default(""),
            description: z.string().default(""),
            publishedAt: z.string().optional(),
          })
          .optional(),
        statistics: z
          .object({
            viewCount: z.string().optional(),
          })
          .optional(),
      })
    )
    .optional(),
});

const YouTubeErrorResponseSchema = z.object({
  error: z
    .object({
      code: z.number().optional(),
      message: z.string().optional(),
      errors: z
        .array(
          z.object({
            reason: z.string().optional(),
            message: z.string().optional(),
          })
        )
        .optional(),
    })
    .optional(),
});

const CHANNEL_ID_REGEX = /^UC[a-zA-Z0-9_-]{22}$/;
const HANDLE_REGEX = /^@[a-zA-Z0-9._-]{3,30}$/;

/**
 * Parse a YouTube channel URL, @handle, /channel/UC..., or raw channel ID.
 */
export function parseChannelInput(rawInput: string): ParsedChannelIdentifier {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new YouTubeSyncError(
      "INVALID_CHANNEL_INPUT",
      "Please enter a YouTube channel URL, @handle, or channel ID."
    );
  }

  if (CHANNEL_ID_REGEX.test(trimmed)) {
    return { kind: "id", value: trimmed };
  }

  if (HANDLE_REGEX.test(trimmed)) {
    return { kind: "handle", value: trimmed };
  }

  let parsedUrl: URL;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    parsedUrl = new URL(withProtocol);
  } catch {
    throw new YouTubeSyncError(
      "INVALID_CHANNEL_INPUT",
      "Invalid YouTube channel URL or handle."
    );
  }

  const host = parsedUrl.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "youtube.com" && host !== "m.youtube.com") {
    throw new YouTubeSyncError(
      "INVALID_CHANNEL_INPUT",
      "URL must be a youtube.com channel link, @handle, or UC... channel ID."
    );
  }

  const segments = parsedUrl.pathname
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) {
    throw new YouTubeSyncError(
      "INVALID_CHANNEL_INPUT",
      "Could not find a channel handle or ID in the URL."
    );
  }

  const first = segments[0]!;
  if (first.startsWith("@") && HANDLE_REGEX.test(first)) {
    return { kind: "handle", value: first };
  }

  if (first === "channel" && segments[1] && CHANNEL_ID_REGEX.test(segments[1])) {
    return { kind: "id", value: segments[1] };
  }

  if (first === "user" && segments[1]) {
    return { kind: "username", value: segments[1] };
  }

  throw new YouTubeSyncError(
    "INVALID_CHANNEL_INPUT",
    "Unsupported YouTube URL format. Use @handle or /channel/UC..."
  );
}

async function fetchYouTubeJson<T>(
  endpoint: string,
  params: Record<string, string>,
  schema: z.ZodType<T>,
  apiKey: string
): Promise<T> {
  const url = new URL(`${YOUTUBE_API_BASE}/${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  url.searchParams.set("key", apiKey);

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Network error calling YouTube API";
    throw new YouTubeSyncError("API_ERROR", message);
  }

  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const parsedErr = YouTubeErrorResponseSchema.safeParse(json);
    const reasons =
      parsedErr.success && parsedErr.data.error?.errors
        ? parsedErr.data.error.errors.map((e) => e.reason ?? "")
        : [];
    const apiMessage =
      (parsedErr.success && parsedErr.data.error?.message) ||
      `YouTube API returned HTTP ${response.status}`;

    if (
      response.status === 403 &&
      reasons.some((r) =>
        ["quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded"].includes(r)
      )
    ) {
      throw new YouTubeSyncError(
        "QUOTA_EXCEEDED",
        "YouTube API quota exceeded. Please try again later.",
        403
      );
    }

    throw new YouTubeSyncError("API_ERROR", apiMessage, response.status);
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new YouTubeSyncError(
      "API_ERROR",
      "Unexpected response shape from YouTube API."
    );
  }
  return parsed.data;
}

export interface RepresentativeSamplingOptions {
  totalLimit?: number;
  newestCount?: number;
  topViewedCount?: number;
  oldestCount?: number;
}

function parsePublishedTimestamp(publishedAt: string | null): number {
  if (!publishedAt) return 0;
  const ms = Date.parse(publishedAt);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Deduplicate videos by `youtubeVideoId` and select a representative mix
 * (default: 15 newest + 20 top-viewed older + 15 oldest from the window = 50).
 */
export function selectRepresentativeVideos<
  T extends {
    youtubeVideoId: string;
    publishedAt: string | null;
    viewCount: number;
  },
>(videos: T[], options?: RepresentativeSamplingOptions): T[] {
  const totalLimit = Math.max(1, options?.totalLimit ?? 50);
  const newestCount = Math.max(0, options?.newestCount ?? 15);
  const topViewedCount = Math.max(0, options?.topViewedCount ?? 20);
  const oldestCount = Math.max(0, options?.oldestCount ?? 15);

  const seenIds = new Set<string>();
  const deduped: T[] = [];
  for (const video of videos) {
    if (!seenIds.has(video.youtubeVideoId)) {
      seenIds.add(video.youtubeVideoId);
      deduped.push(video);
    }
  }

  if (deduped.length <= totalLimit) {
    return deduped;
  }

  const pickedIds = new Set<string>();
  const selected: T[] = [];

  const pick = (candidate: T) => {
    if (selected.length >= totalLimit || pickedIds.has(candidate.youtubeVideoId)) {
      return false;
    }
    pickedIds.add(candidate.youtubeVideoId);
    selected.push(candidate);
    return true;
  };

  // 1. Up to `newestCount` newest uploads (publishedAt desc)
  const byNewest = [...deduped].sort(
    (a, b) =>
      parsePublishedTimestamp(b.publishedAt) -
      parsePublishedTimestamp(a.publishedAt)
  );
  for (const video of byNewest.slice(0, newestCount)) {
    pick(video);
  }

  const remaining = deduped.filter((v) => !pickedIds.has(v.youtubeVideoId));

  // 2. Up to `topViewedCount` highest-view videos from remaining window
  const byViewsDesc = [...remaining].sort((a, b) => b.viewCount - a.viewCount);
  let topPicked = 0;
  for (const video of byViewsDesc) {
    if (topPicked >= topViewedCount || selected.length >= totalLimit) break;
    if (pick(video)) {
      topPicked += 1;
    }
  }

  // 3. Up to `oldestCount` oldest videos from remaining window
  const byOldest = [...remaining].sort(
    (a, b) =>
      parsePublishedTimestamp(a.publishedAt) -
      parsePublishedTimestamp(b.publishedAt)
  );
  let oldestPicked = 0;
  for (const video of byOldest) {
    if (oldestPicked >= oldestCount || selected.length >= totalLimit) break;
    if (pick(video)) {
      oldestPicked += 1;
    }
  }

  // 4. Fill any leftover slots up to `totalLimit` by viewCount desc
  for (const video of byViewsDesc) {
    if (selected.length >= totalLimit) break;
    pick(video);
  }

  return selected;
}

/**
 * Sync channel metadata and up to `maxVideos` videos using
 * channels.list + playlistItems.list + videos.list (never search.list).
 */
export async function syncYouTubeChannel(
  channelInput: string,
  options?: {
    maxVideos?: number;
    fetchWindow?: number;
    samplingMode?: "recent" | "representative";
    apiKey?: string;
  }
): Promise<SyncChannelResult> {
  const apiKey = options?.apiKey ?? process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    throw new YouTubeSyncError(
      "MISSING_API_KEY",
      "YOUTUBE_API_KEY is not configured on the server."
    );
  }

  const maxVideos = Math.max(1, Math.min(options?.maxVideos ?? 50, 500));
  const samplingMode = options?.samplingMode ?? "recent";
  const playlistCap =
    samplingMode === "representative"
      ? Math.max(maxVideos, Math.min(options?.fetchWindow ?? 250, 500))
      : maxVideos;
  const identifier = parseChannelInput(channelInput);

  const channelParams: Record<string, string> = {
    part: "contentDetails,snippet",
  };
  if (identifier.kind === "id") {
    channelParams.id = identifier.value;
  } else if (identifier.kind === "handle") {
    channelParams.forHandle = identifier.value;
  } else {
    channelParams.forUsername = identifier.value;
  }

  const channelData = await fetchYouTubeJson(
    "channels",
    channelParams,
    ChannelListResponseSchema,
    apiKey
  );

  const item = channelData.items?.[0];
  if (!item) {
    throw new YouTubeSyncError(
      "CHANNEL_NOT_FOUND",
      "YouTube channel not found.",
      404
    );
  }

  const thumbnails = item.snippet.thumbnails;
  const thumbnailUrl =
    thumbnails?.high?.url ??
    thumbnails?.medium?.url ??
    thumbnails?.default?.url ??
    null;

  const channel: SyncedChannelInfo = {
    youtubeChannelId: item.id,
    handle: item.snippet.customUrl ?? (identifier.kind === "handle" ? identifier.value : null),
    title: item.snippet.title,
    thumbnailUrl,
    uploadsPlaylistId: item.contentDetails.relatedPlaylists.uploads,
  };

  // Paginate uploads playlist via playlistItems.list
  const videoIds: string[] = [];
  let pageToken: string | undefined;

  while (videoIds.length < playlistCap) {
    const remaining = playlistCap - videoIds.length;
    const pageSize = Math.min(50, remaining);

    const playlistParams: Record<string, string> = {
      part: "contentDetails,snippet",
      playlistId: channel.uploadsPlaylistId,
      maxResults: String(pageSize),
    };
    if (pageToken) {
      playlistParams.pageToken = pageToken;
    }

    const playlistData = await fetchYouTubeJson(
      "playlistItems",
      playlistParams,
      PlaylistItemsResponseSchema,
      apiKey
    );

    for (const entry of playlistData.items ?? []) {
      const vid =
        entry.contentDetails?.videoId ?? entry.snippet?.resourceId?.videoId;
      if (vid && !videoIds.includes(vid)) {
        videoIds.push(vid);
        if (videoIds.length >= playlistCap) break;
      }
    }

    if (!playlistData.nextPageToken || (playlistData.items?.length ?? 0) === 0) {
      break;
    }
    pageToken = playlistData.nextPageToken;
  }

  // Batch fetch full descriptions + viewCount via videos.list (50 IDs per call)
  const videos: SyncedVideo[] = [];
  for (let i = 0; i < videoIds.length; i += 50) {
    const batch = videoIds.slice(i, i + 50);
    const videosData = await fetchYouTubeJson(
      "videos",
      {
        part: "snippet,statistics",
        id: batch.join(","),
      },
      VideosListResponseSchema,
      apiKey
    );

    for (const v of videosData.items ?? []) {
      const rawViews = v.statistics?.viewCount;
      const viewCount = rawViews ? Number.parseInt(rawViews, 10) : 0;
      videos.push({
        youtubeVideoId: v.id,
        title: v.snippet?.title ?? "",
        description: v.snippet?.description ?? "",
        publishedAt: v.snippet?.publishedAt ?? null,
        viewCount: Number.isFinite(viewCount) ? viewCount : 0,
      });
    }
  }

  const sampledVideos =
    samplingMode === "representative"
      ? selectRepresentativeVideos(videos, { totalLimit: maxVideos })
      : videos.slice(0, maxVideos);

  return { channel, videos: sampledVideos };
}
