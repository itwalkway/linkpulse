/**
 * Pure helpers for FreeScanForm lifecycle & BFCache/navigation reset logic.
 */

export function shouldResetScanOnPageShow(
  persisted: boolean,
  isSubmitting: boolean
): boolean {
  return persisted || isSubmitting;
}

export function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = (err as { name?: unknown }).name;
  return name === "AbortError";
}
