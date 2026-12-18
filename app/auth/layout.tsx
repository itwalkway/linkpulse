import type { Metadata } from "next";
import Link from "next/link";
import { Activity } from "lucide-react";

export const metadata: Metadata = {
  title: "Account",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950">
      <Link
        href="/"
        className="mb-8 flex items-center gap-2 font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-600 text-white">
          <Activity className="h-4 w-4" />
        </span>
        <span>LinkPulse</span>
      </Link>
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        {children}
      </div>
    </div>
  );
}
