"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/src/lib/supabase/client";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const claimId = searchParams.get("claim");
  const claimToken = searchParams.get("t");
  const plan = searchParams.get("plan");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (claimId) return;
    const supabase = createSupabaseBrowserClient();
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        router.replace("/dashboard");
      }
    });
  }, [claimId, router]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setIsLoading(true);

    const supabase = createSupabaseBrowserClient();
    const callbackUrl = new URL("/auth/callback", window.location.origin);
    if (claimId && claimToken) {
      callbackUrl.searchParams.set("claim", claimId);
      callbackUrl.searchParams.set("t", claimToken);
    }

    const { data, error: signUpErr } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: callbackUrl.toString(),
      },
    });

    if (signUpErr) {
      setError(signUpErr.message);
      setIsLoading(false);
      return;
    }

    if (data.session) {
      if (claimId && claimToken) {
        const claimRes = await fetch("/api/channels/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channelId: claimId, token: claimToken }),
        });
        if (claimRes.ok) {
          router.push(`/dashboard/channels/${claimId}`);
          router.refresh();
          return;
        }
      }
      router.push("/dashboard");
      router.refresh();
      return;
    }

    setInfoMessage(
      "Check your email to confirm your account. Once confirmed, your channel scan will be saved automatically."
    );
    setIsLoading(false);
  }

  const claimQuery =
    claimId && claimToken
      ? `?claim=${encodeURIComponent(claimId)}&t=${encodeURIComponent(claimToken)}`
      : "";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Create your account</h1>
        <p className="mt-1 text-sm text-zinc-500">
          {claimId
            ? "Save this scan and enable weekly zero-OAuth monitoring."
            : plan === "pro"
              ? "Join Pro (Beta) early access — no credit card required."
              : plan === "creator"
                ? "Start Creator (Beta) free — no credit card required."
                : "Start monitoring your YouTube links without OAuth."}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-sm font-medium" htmlFor="signup-email">
            Email
          </label>
          <input
            id="signup-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium" htmlFor="signup-password">
            Password (min 6 characters)
          </label>
          <input
            id="signup-password"
            type="password"
            minLength={6}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
        </div>

        {error ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}

        {infoMessage ? (
          <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            {infoMessage}
          </p>
        ) : null}

        <Button
          type="submit"
          disabled={isLoading}
          className="h-10 w-full bg-emerald-600 text-white hover:bg-emerald-700"
        >
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Creating account...
            </>
          ) : (
            "Create account"
          )}
        </Button>
      </form>

      <p className="text-center text-sm text-zinc-500">
        Already have an account?{" "}
        <Link
          href={`/auth/login${claimQuery}`}
          className="font-medium text-emerald-600 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="py-8 text-center text-sm">Loading...</div>}>
      <SignupForm />
    </Suspense>
  );
}
