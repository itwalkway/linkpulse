import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SettingsForm } from "@/src/components/dashboard/settings-form";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";

async function SettingsContent() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("email, notification_email, weekly_digest_enabled")
    .eq("id", user.id)
    .maybeSingle();

  const { data: channels } = await supabase
    .from("channels")
    .select("id, title, handle, youtube_channel_id")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });

  const initialEmail =
    (profile?.notification_email as string | null) ??
    (profile?.email as string | null) ??
    user.email ??
    "";
  const initialWeeklyDigest =
    (profile?.weekly_digest_enabled as boolean | null) ?? true;

  const channelSummaries = (channels ?? []).map((c) => ({
    id: c.id as string,
    title: (c.title as string) || (c.youtube_channel_id as string),
    handle: (c.handle as string | null) ?? null,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Manage email alert preferences and monitored channels.
        </p>
      </div>

      <SettingsForm
        initialEmail={initialEmail}
        initialWeeklyDigest={initialWeeklyDigest}
        channels={channelSummaries}
      />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-zinc-500">
          Loading settings...
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
