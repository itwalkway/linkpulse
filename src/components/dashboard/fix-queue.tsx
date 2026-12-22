"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  EyeOff,
  Link2,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { sortFixQueueItems } from "@/src/lib/dashboard/queue-sort";
import { computeRevenueRiskEstimate } from "@/src/lib/dashboard/revenue-estimate";
import type { DeduplicatedVideoEntry } from "@/src/lib/scanner/dedup";
import {
  ignoreLinkAction,
  markLinkFixedAction,
  restoreLinkAction,
  whitelistDomainAction,
  type DashboardActionResult,
} from "@/app/dashboard/actions";

export interface ArchivedLinkItem {
  id: string;
  normalizedUrl: string;
  vendorDomain: string;
  status: string;
  isFixed: boolean;
  isIgnored: boolean;
}

export interface FixQueueItem {
  id: string;
  normalizedUrl: string;
  vendorDomain: string;
  linkCategory: string;
  status: string;
  finalUrl: string | null;
  statusReason: string | null;
  uniqueVideos: DeduplicatedVideoEntry[];
  uniqueVideoCount: number;
  totalMentions: number;
  combinedViews: number;
  combinedVelocity30d: number;
}

const BADGE_MAP: Record<string, { label: string; className: string }> = {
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
  soft_404: {
    label: "Soft-404",
    className:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900",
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

export function PriorityFixQueue({
  channelId,
  items,
  archivedLinks = [],
}: {
  channelId: string;
  items: FixQueueItem[];
  archivedLinks?: ArchivedLinkItem[];
}) {
  const [ctrPercent, setCtrPercent] = useState(1.5);
  const [epcDollars, setEpcDollars] = useState(0.2);
  const [sortBy, setSortBy] = useState<"views" | "velocity">("views");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [replacementUrls, setReplacementUrls] = useState<
    Record<string, string>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [clipboardError, setClipboardError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const riskEstimate = computeRevenueRiskEstimate(
    items,
    ctrPercent,
    epcDollars
  );

  const sortedItems = sortFixQueueItems(items, sortBy);

  async function handleCopyFindReplace(item: FixQueueItem) {
    setClipboardError(null);
    const replacement = replacementUrls[item.id]?.trim();
    const lines: string[] = [
      `Find URL: ${item.normalizedUrl}`,
      replacement ? `Replace with: ${replacement}` : "Replace with: [NEW_URL]",
      "",
      `Affected videos (${item.uniqueVideoCount}):`,
      ...item.uniqueVideos.map((v) => {
        const lineNums = v.mentions.map((m) => `Line ${m.lineNumber}`).join(", ");
        return `- ${v.videoTitle} (${lineNums}) -> https://www.youtube.com/watch?v=${v.youtubeVideoId}`;
      }),
    ];

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 2000);
    } catch {
      setClipboardError(
        "Clipboard access was blocked by your browser. Copy the URL manually."
      );
    }
  }

  function runAction(fn: () => Promise<DashboardActionResult>) {
    setActionError(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setActionError(res.error ?? "Action failed. Please try again.");
      }
    });
  }

  function toggleExpand(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="space-y-6">
      {/* View Velocity & Estimated Revenue at Risk Widget */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-md">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                View Velocity &amp; Est. Revenue at Risk
              </h2>
              <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                Estimate
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              {riskEstimate.affectedIssueCount === 0
                ? "No confirmed/suspect broken, Soft-404, param-dropped, or rotted links in the active queue."
                : riskEstimate.isColdStart
                  ? `Velocity building (check back after next sync) · ~${riskEstimate.affectedTotalViews.toLocaleString()} total catalog views on ${riskEstimate.affectedIssueCount} high-risk ${riskEstimate.affectedIssueCount === 1 ? "link" : "links"}.`
                  : `Based on ${riskEstimate.affectedDeltaViews.toLocaleString()} recent delta views across ${riskEstimate.affectedIssueCount} broken/param-dropped/rotted links (excludes Needs Manual Check).`}
            </p>
            <p className="mt-1 text-[11px] text-zinc-400">
              Illustrative estimate from your editable assumptions — not actual
              revenue data.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <div className="w-40 space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-500">CTR Estimate</span>
                <span className="font-mono font-medium">
                  {ctrPercent.toFixed(1)}%
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={5.0}
                step={0.1}
                value={ctrPercent}
                onChange={(e) => setCtrPercent(Number(e.target.value))}
                aria-label="Editable CTR estimate percentage"
                className="w-full accent-emerald-600"
              />
            </div>

            <div className="w-44 space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-500">Est. Earnings / Click</span>
                <span className="font-mono font-medium">
                  ${epcDollars.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={2.0}
                step={0.05}
                value={epcDollars}
                onChange={(e) => setEpcDollars(Number(e.target.value))}
                aria-label="Editable estimated earnings per click in dollars"
                className="w-full accent-emerald-600"
              />
            </div>

            <div className="flex items-center gap-5">
              <div className="text-right">
                <div className="text-xs text-zinc-500">
                  Est. Monthly Clicks at Risk
                </div>
                <div className="text-xl font-bold text-amber-600">
                  {riskEstimate.isColdStart
                    ? "—"
                    : `~${riskEstimate.estimatedMonthlyClicks.toLocaleString()}`}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-zinc-500">
                  Est. Monthly Revenue at Risk
                </div>
                <div className="text-xl font-bold text-red-600">
                  {riskEstimate.isColdStart
                    ? "—"
                    : `~$${riskEstimate.estimatedMonthlyRevenue.toLocaleString(
                        undefined,
                        {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 2,
                        }
                      )}`}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Queue Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          Grouped Priority Fix Queue ({items.length})
        </h2>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-zinc-500">Sort within severity:</span>
          <button
            type="button"
            onClick={() => setSortBy("views")}
            className={`rounded-md px-2.5 py-1 font-medium ${
              sortBy === "views"
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "border border-zinc-200 bg-white text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            }`}
          >
            Combined Views
          </button>
          <button
            type="button"
            onClick={() => setSortBy("velocity")}
            className={`rounded-md px-2.5 py-1 font-medium ${
              sortBy === "velocity"
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "border border-zinc-200 bg-white text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            }`}
          >
            View Velocity
          </button>
        </div>
      </div>

      {actionError || clipboardError ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          {actionError || clipboardError}
        </div>
      ) : null}

      {/* Empty State */}
      {sortedItems.length === 0 ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-10 text-center dark:border-emerald-900 dark:bg-emerald-950/20">
          <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
          <h3 className="mt-3 text-base font-semibold">
            All monitored links look healthy
          </h3>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Zero broken, param-dropped, or rotted links in this channel&apos;s
            active queue.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedItems.map((item) => {
            const badge = BADGE_MAP[item.status] ?? BADGE_MAP.needs_manual_check!;
            const isExpanded = !!expandedIds[item.id];

            return (
              <div
                key={item.id}
                className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => toggleExpand(item.id)}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    {isExpanded ? (
                      <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                    ) : (
                      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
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
                        <p className="text-xs text-zinc-500">
                          {item.statusReason}
                        </p>
                      ) : null}
                    </div>
                  </button>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 pl-6 sm:pl-0">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        runAction(() => markLinkFixedAction(item.id, channelId))
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Fixed
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        runAction(() => ignoreLinkAction(item.id, channelId))
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      Ignore
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      title="Suppresses redirect & manual-check alerts for this domain; 404/broken link checks remain active"
                      onClick={() =>
                        runAction(() =>
                          whitelistDomainAction(channelId, item.vendorDomain)
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Mute {item.vendorDomain}
                    </button>
                  </div>
                </div>

                {isExpanded ? (
                  <div className="divide-y divide-zinc-100 border-t border-zinc-100 bg-zinc-50/70 dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950/50">
                    <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <input
                        type="url"
                        value={replacementUrls[item.id] ?? ""}
                        onChange={(e) =>
                          setReplacementUrls((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="New URL (optional)"
                        aria-label={`Replacement URL for ${item.normalizedUrl}`}
                        className="h-8 w-full rounded-md border border-zinc-200 bg-white px-2.5 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 sm:max-w-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopyFindReplace(item)}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-md border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-50 sm:self-center dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy Find/Replace
                          </>
                        )}
                      </button>
                    </div>

                    {item.uniqueVideos.map((video) => (
                      <div
                        key={video.youtubeVideoId}
                        className="flex flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 text-sm font-medium">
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
                          href={`https://studio.youtube.com/video/${video.youtubeVideoId}/edit`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 sm:self-center dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                        >
                          Open in YouTube Studio
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {/* Fixed / Ignored Links with Restore */}
      {archivedLinks.length > 0 ? (
        <details className="group rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            <span className="flex items-center gap-2">
              <ChevronRight className="h-4 w-4 text-zinc-400 transition-transform group-open:rotate-90" />
              Fixed / Ignored Links ({archivedLinks.length})
            </span>
            <span className="text-xs font-normal text-zinc-500">
              Restore to resume active alerts
            </span>
          </summary>

          <div className="divide-y divide-zinc-100 border-t border-zinc-100 dark:divide-zinc-800 dark:border-zinc-800">
            {archivedLinks.map((link) => (
              <div
                key={link.id}
                className="flex flex-col justify-between gap-3 px-5 py-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="break-all [overflow-wrap:anywhere] font-mono text-xs text-zinc-900 dark:text-zinc-100">
                    {link.normalizedUrl}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    {link.isFixed ? "Marked Fixed" : "Ignored / Muted"} ·{" "}
                    {link.vendorDomain}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    runAction(() => restoreLinkAction(link.id, channelId))
                  }
                  className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 sm:self-center dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore
                </button>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
