import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowRight, Tv } from "lucide-react";
import { FreeScanForm } from "@/src/components/free-scan-form";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";

async function DashboardChannelsContent() {
  await connection();
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const { data: channels, error: channelsErr } = await supabase
    .from("channels")
    .select("id, title, handle, youtube_channel_id, last_synced_at")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });

  if (channelsErr) {
    console.error("[dashboard] failed to load channels:", {
      code: channelsErr.code,
      message: channelsErr.message,
      details: channelsErr.details,
      hint: channelsErr.hint,
    });
  }

  const list = channels ?? [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Monitored Channels
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Select a channel to inspect its Priority Fix Queue and link health.
          </p>
        </div>
      </div>

      {channelsErr ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          Unable to load your saved channels ({channelsErr.code ?? "DB_ERROR"}).
          Ensure all Supabase migrations (including authenticated table grants)
          have been applied.
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="max-w-xl space-y-4">
            <Tv className="h-8 w-8 text-emerald-600" />
            <h2 className="text-lg font-semibold">No saved channels yet</h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Run a free scan below and click &ldquo;Save this channel&rdquo; on
              the report to start weekly monitoring.
            </p>
            <FreeScanForm />
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {list.map((ch) => (
            <Link
              key={ch.id as string}
              href={`/dashboard/channels/${ch.id as string}`}
              prefetch={false}
              className="group flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-5 transition hover:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div>
                <h2 className="font-semibold text-zinc-950 group-hover:text-emerald-700 dark:text-zinc-50 dark:group-hover:text-emerald-400">
                  {(ch.title as string) || (ch.youtube_channel_id as string)}
                </h2>
                {ch.handle ? (
                  <p className="text-sm text-zinc-500">{ch.handle as string}</p>
                ) : null}
                <p className="mt-2 text-xs text-zinc-400">
                  Last synced:{" "}
                  {ch.last_synced_at
                    ? new Date(ch.last_synced_at as string).toLocaleDateString()
                    : "Pending"}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-zinc-400 group-hover:text-emerald-600" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-zinc-500">
          Loading channels...
        </div>
      }
    >
      <DashboardChannelsContent />
    </Suspense>
  );
}
