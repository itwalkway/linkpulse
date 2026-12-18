"use client";

import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { syncChannelNowAction } from "@/app/dashboard/actions";

export function SyncChannelButton({ channelId }: { channelId: string }) {
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  function handleSync() {
    setFeedback(null);
    startTransition(async () => {
      const res = await syncChannelNowAction(channelId);
      setFeedback(res.message);
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        onClick={handleSync}
        disabled={isPending}
        variant="outline"
        className="h-9 text-xs font-medium"
      >
        <RefreshCw
          className={`mr-1.5 h-3.5 w-3.5 ${isPending ? "animate-spin" : ""}`}
        />
        {isPending ? "Syncing..." : "Sync Now"}
      </Button>
      {feedback ? (
        <span className="text-xs text-zinc-500">{feedback}</span>
      ) : null}
    </div>
  );
}
