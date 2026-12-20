"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { ArrowRight, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  isAbortError,
  shouldResetOnVisibilityChange,
  shouldResetScanOnPageShow,
} from "@/src/lib/scan-form-state";

interface FreeScanFormProps {
  placeholder?: string;
  buttonLabel?: string;
}

export function FreeScanForm({
  placeholder = "https://youtube.com/@mkbhd or @handle",
  buttonLabel = "Scan Last 50 Videos Free",
}: FreeScanFormProps) {
  const [channelInput, setChannelInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSubmittingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const resetScanState = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    isSubmittingRef.current = false;
    setIsLoading(false);
  }, []);

  useEffect(() => {
    // Re-activation / mount safety: clear any preserved loading state if no fetch is active
    const reactivationTimer = window.setTimeout(() => {
      if (!abortControllerRef.current) {
        resetScanState();
      }
    }, 0);

    const handlePageHide = () => {
      resetScanState();
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (
        shouldResetScanOnPageShow(
          event.persisted,
          abortControllerRef.current !== null
        )
      ) {
        resetScanState();
      }
    };

    const handlePopState = () => {
      resetScanState();
    };

    const handleVisibilityChange = () => {
      if (
        shouldResetOnVisibilityChange(
          document.visibilityState,
          abortControllerRef.current !== null
        )
      ) {
        resetScanState();
      }
    };

    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("popstate", handlePopState);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearTimeout(reactivationTimer);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("popstate", handlePopState);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      resetScanState();
    };
  }, [resetScanState]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmittingRef.current || abortControllerRef.current) return;

    const trimmed = channelInput.trim();
    if (!trimmed) {
      setError("Enter a YouTube channel URL, @handle, or UC... channel ID.");
      return;
    }

    setError(null);
    isSubmittingRef.current = true;
    setIsLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch("/api/scan/free", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelInput: trimmed }),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => null)) as {
        scanUrl?: string;
        error?: string;
      } | null;

      if (!response.ok || !data?.scanUrl) {
        setError(data?.error ?? "Unable to scan channel. Please try again.");
        isSubmittingRef.current = false;
        abortControllerRef.current = null;
        setIsLoading(false);
        return;
      }

      abortControllerRef.current = null;
      isSubmittingRef.current = false;
      setIsLoading(false);
      window.location.assign(data.scanUrl);
    } catch (err) {
      if (isAbortError(err)) {
        return;
      }
      setError("Network error while starting the scan. Please try again.");
      isSubmittingRef.current = false;
      abortControllerRef.current = null;
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-2.5">
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={channelInput}
            onChange={(e) => setChannelInput(e.target.value)}
            placeholder={placeholder}
            aria-label="YouTube channel URL or handle"
            disabled={isLoading}
            className="h-11 w-full rounded-lg border border-zinc-300 bg-white pl-10 pr-3.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <Button
          type="submit"
          disabled={isLoading}
          className="h-11 rounded-lg bg-emerald-600 px-5 text-sm font-medium text-white hover:bg-emerald-700"
        >
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Scanning 50 videos...
            </>
          ) : (
            <>
              {buttonLabel}
              <ArrowRight className="ml-2 h-4 w-4" />
            </>
          )}
        </Button>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          No login or YouTube OAuth required. Reads public video descriptions
          only.
        </p>
      )}
    </form>
  );
}
