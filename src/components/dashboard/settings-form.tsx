"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  deleteChannelAction,
  updateProfileSettingsAction,
} from "@/app/dashboard/actions";

interface ChannelSummary {
  id: string;
  title: string;
  handle: string | null;
}

export function SettingsForm({
  initialEmail,
  initialWeeklyDigest,
  channels,
}: {
  initialEmail: string;
  initialWeeklyDigest: boolean;
  channels: ChannelSummary[];
}) {
  const [email, setEmail] = useState(initialEmail);
  const [weeklyDigest, setWeeklyDigest] = useState(initialWeeklyDigest);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const res = await updateProfileSettingsAction(email, weeklyDigest);
      setMessage(res.message);
    });
  }

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <h2 className="text-base font-semibold">Email Alerts &amp; Digest</h2>

        <div className="space-y-1.5">
          <label className="text-sm font-medium" htmlFor="notify-email">
            Notification Email
          </label>
          <input
            id="notify-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-10 w-full max-w-md rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
        </div>

        <label className="flex items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={weeklyDigest}
            onChange={(e) => setWeeklyDigest(e.target.checked)}
            className="h-4 w-4 accent-emerald-600"
          />
          <span>Send weekly All-Clear digest when no new issues are found</span>
        </label>

        <div className="flex items-center gap-3">
          <Button
            type="submit"
            disabled={isPending}
            className="bg-emerald-600 text-white hover:bg-emerald-700"
          >
            {isPending ? "Saving..." : "Save preferences"}
          </Button>
          {message ? (
            <span className="text-sm text-zinc-600 dark:text-zinc-300">
              {message}
            </span>
          ) : null}
        </div>
      </form>

      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-base font-semibold">Saved Channels</h2>
        {channels.length === 0 ? (
          <p className="text-sm text-zinc-500">No channels saved.</p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {channels.map((ch) => (
              <div
                key={ch.id}
                className="flex items-center justify-between py-3"
              >
                <div>
                  <div className="text-sm font-medium">{ch.title}</div>
                  {ch.handle ? (
                    <div className="text-xs text-zinc-500">{ch.handle}</div>
                  ) : null}
                </div>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(() => deleteChannelAction(ch.id))
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Channel
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
