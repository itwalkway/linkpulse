/**
 * Pure helpers for FreeScanForm lifecycle & BFCache/navigation reset logic.
 */

export function shouldResetScanOnPageShow(
  persisted: boolean,
  hasActiveFetch: boolean
): boolean {
  return persisted || !hasActiveFetch;
}

export function shouldResetOnVisibilityChange(
  visibilityState: string,
  hasActiveFetch: boolean
): boolean {
  return visibilityState === "visible" && !hasActiveFetch;
}

export function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = (err as { name?: unknown }).name;
  return name === "AbortError";
}
