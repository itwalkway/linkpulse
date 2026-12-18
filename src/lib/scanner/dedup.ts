export interface VideoOccurrenceInput {
  videoId: string;
  youtubeVideoId: string;
  videoTitle: string;
  viewCount: number;
  viewVelocity30d?: number;
  lineNumber: number;
  lineSnippet: string;
}

export interface DeduplicatedVideoEntry {
  videoId: string;
  youtubeVideoId: string;
  videoTitle: string;
  viewCount: number;
  viewVelocity30d: number;
  mentions: Array<{
    lineNumber: number;
    lineSnippet: string;
  }>;
}

export interface DeduplicatedVideoStats {
  uniqueVideos: DeduplicatedVideoEntry[];
  uniqueVideoCount: number;
  totalMentions: number;
  combinedViews: number;
  combinedVelocity30d: number;
}

/**
 * Deduplicate multiple line mentions of the same tracked link within a single video
 * so video counts and combined views are never double-counted.
 */
export function deduplicateVideoOccurrences(
  occurrences: VideoOccurrenceInput[]
): DeduplicatedVideoStats {
  const byVideo = new Map<string, DeduplicatedVideoEntry>();

  for (const occ of occurrences) {
    const key = occ.videoId || occ.youtubeVideoId;
    const existing = byVideo.get(key);
    if (existing) {
      existing.mentions.push({
        lineNumber: occ.lineNumber,
        lineSnippet: occ.lineSnippet,
      });
    } else {
      byVideo.set(key, {
        videoId: occ.videoId,
        youtubeVideoId: occ.youtubeVideoId,
        videoTitle: occ.videoTitle,
        viewCount: occ.viewCount,
        viewVelocity30d: occ.viewVelocity30d ?? 0,
        mentions: [
          {
            lineNumber: occ.lineNumber,
            lineSnippet: occ.lineSnippet,
          },
        ],
      });
    }
  }

  const uniqueVideos = Array.from(byVideo.values());
  let combinedViews = 0;
  let combinedVelocity30d = 0;

  for (const v of uniqueVideos) {
    combinedViews += v.viewCount;
    combinedVelocity30d += v.viewVelocity30d;
  }

  return {
    uniqueVideos,
    uniqueVideoCount: uniqueVideos.length,
    totalMentions: occurrences.length,
    combinedViews,
    combinedVelocity30d,
  };
}
