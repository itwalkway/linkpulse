"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import type { DeduplicatedVideoEntry } from "@/src/lib/scanner/dedup";

export function ScanVideoList({
  videos,
  initialLimit = 3,
}: {
  videos: DeduplicatedVideoEntry[];
  initialLimit?: number;
}) {
  const [showAll, setShowAll] = useState(false);

  const visibleVideos = showAll ? videos : videos.slice(0, initialLimit);
  const hasMore = videos.length > initialLimit;

  return (
    <div className="mt-4 overflow-hidden rounded-lg border border-zinc-100 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/50">
      <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
        {visibleVideos.map((video) => {
          const studioUrl = `https://studio.youtube.com/video/${video.youtubeVideoId}/edit`;
          return (
            <div
              key={video.youtubeVideoId}
              className="flex flex-col justify-between gap-3 p-3 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  <span className="truncate">{video.videoTitle}</span>
                  <span className="shrink-0 text-xs font-normal text-zinc-500">
                    {video.viewCount.toLocaleString()} views
                  </span>
                </div>
                <div className="space-y-0.5">
                  {video.mentions.map((m, idx) => (
                    <p
                      key={`${video.youtubeVideoId}-${m.lineNumber}-${idx}`}
                      className="break-all [overflow-wrap:anywhere] font-mono text-xs text-zinc-500"
                    >
                      Line {m.lineNumber}: {m.lineSnippet}
                    </p>
                  ))}
                </div>
              </div>

              <a
                href={studioUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 sm:self-center dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Edit in YouTube Studio
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          );
        })}
      </div>

      {hasMore ? (
        <button
          type="button"
          onClick={() => setShowAll((prev) => !prev)}
          className="flex w-full items-center justify-center gap-1.5 border-t border-zinc-100 bg-white/80 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          {showAll ? (
            <>
              Show fewer videos
              <ChevronUp className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              Show all {videos.length} videos
              <ChevronDown className="h-3.5 w-3.5" />
            </>
          )}
        </button>
      ) : null}
    </div>
  );
}
