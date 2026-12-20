import type { Metadata } from "next";
import Link from "next/link";
import { Activity, LogOut, Settings } from "lucide-react";
import { signOutAction } from "@/app/dashboard/actions";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: {
    index: false,
    follow: false,
  },
};

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              prefetch={false}
              className="flex items-center gap-2 font-semibold tracking-tight"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-600 text-white">
                <Activity className="h-4 w-4" />
              </span>
              <span>LinkPulse</span>
            </Link>

            <nav className="flex items-center gap-4 text-sm text-zinc-600 dark:text-zinc-400">
              <Link
                href="/"
                prefetch={false}
                className="hover:text-zinc-950 dark:hover:text-zinc-50"
              >
                Free Checker
              </Link>
              <Link
                href="/dashboard"
                prefetch={false}
                className="hover:text-zinc-950 dark:hover:text-zinc-50"
              >
                Channels
              </Link>
              <Link
                href="/dashboard/settings"
                prefetch={false}
                className="flex items-center gap-1.5 hover:text-zinc-950 dark:hover:text-zinc-50"
              >
                <Settings className="h-3.5 w-3.5" />
                Settings
              </Link>
            </nav>
          </div>

          <form action={signOutAction}>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>
    </div>
  );
}
