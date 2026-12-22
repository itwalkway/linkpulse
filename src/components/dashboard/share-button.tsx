"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Link2, Share2, Trash2 } from "lucide-react";
import {
  createOrRotateShareLinkAction,
  revokeShareLinkAction,
} from "@/app/dashboard/actions";

export function ShareReportButton({
  channelId,
  hasActiveShareLink,
}: {
  channelId: string;
  hasActiveShareLink: boolean;
}) {
  const [active, setActive] = useState(hasActiveShareLink);
  const [sharePath, setSharePath] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleCreateOrRotate() {
    setError(null);
    setCopied(false);
    startTransition(async () => {
      const res = await createOrRotateShareLinkAction(channelId);
      if (!res.ok || !res.shareUrl) {
        setError(res.error ?? "Failed to generate share link.");
        return;
      }
      setActive(true);
      setSharePath(res.shareUrl);
      const fullUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${res.shareUrl}`
          : res.shareUrl;
      try {
        await navigator.clipboard.writeText(fullUrl);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
      } catch {
        // Clipboard permission denied — user can still copy from inline box
      }
    });
  }

  function handleRevoke() {
    setError(null);
    setCopied(false);
    startTransition(async () => {
      const res = await revokeShareLinkAction(channelId);
      if (!res.ok) {
        setError(res.error ?? "Failed to revoke share link.");
        return;
      }
      setActive(false);
      setSharePath(null);
    });
  }

  async function handleCopyExisting() {
    if (!sharePath) return;
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${sharePath}`
        : sharePath;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Could not copy automatically. Copy the link below.");
    }
  }

  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={isPending}
          onClick={handleCreateOrRotate}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <Share2 className="h-3.5 w-3.5" />
          {active ? "Rotate Share Link" : "Share Report"}
        </button>

        {active ? (
          <button
            type="button"
            disabled={isPending}
            onClick={handleRevoke}
            title="Revoke active read-only share link"
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:bg-zinc-900 dark:text-red-300 dark:hover:bg-red-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Revoke
          </button>
        ) : null}
      </div>

      {sharePath ? (
        <div className="flex max-w-full items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <Link2 className="h-3.5 w-3.5 shrink-0" />
          <span className="max-w-[220px] truncate font-mono sm:max-w-xs">
            {sharePath}
          </span>
          <button
            type="button"
            onClick={handleCopyExisting}
            className="inline-flex shrink-0 items-center gap-1 font-medium underline"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy
              </>
            )}
          </button>
        </div>
      ) : active ? (
        <p className="text-[11px] text-zinc-500">
          Read-only share link active (rotate to generate a new URL)
        </p>
      ) : null}

      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
