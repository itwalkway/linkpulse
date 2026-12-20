export interface PrioritizableLink {
  status: string;
  is_monitored: boolean;
  is_ignored: boolean;
  fixed_at?: string | null;
  last_checked_at?: string | null;
  next_recheck_at?: string | null;
}

export interface PrioritizedLinkBatch<T extends PrioritizableLink> {
  batch: T[];
  totalEligible: number;
  totalPendingBeforeRun: number;
  remainingPendingAfterBatch: number;
  waitingRetryCount: number;
}

/**
 * Filter and sort monitored links so `pending` links run first, followed by
 * unchecked (`last_checked_at == null`) and oldest-checked links ascending.
 * Skips `suspect_fail` rows whose `next_recheck_at` is still in the future.
 */
export function prioritizeLinksForCheck<T extends PrioritizableLink>(
  links: T[],
  limit = 30,
  nowMs: number = Date.now()
): PrioritizedLinkBatch<T> {
  const safeLimit = Math.max(0, limit);
  let waitingRetryCount = 0;

  const eligible = links
    .map((link, index) => ({ link, index }))
    .filter(({ link }) => {
      if (
        !link.is_monitored ||
        link.is_ignored ||
        (link.fixed_at !== null && link.fixed_at !== undefined) ||
        link.status === "format_typo"
      ) {
        return false;
      }

      if (link.status === "suspect_fail" && link.next_recheck_at) {
        const recheckMs = new Date(link.next_recheck_at).getTime();
        if (Number.isFinite(recheckMs) && recheckMs > nowMs) {
          waitingRetryCount += 1;
          return false;
        }
      }

      return true;
    });

  eligible.sort((a, b) => {
    const aPending = a.link.status === "pending" ? 0 : 1;
    const bPending = b.link.status === "pending" ? 0 : 1;
    if (aPending !== bPending) return aPending - bPending;

    const aNull = !a.link.last_checked_at ? 0 : 1;
    const bNull = !b.link.last_checked_at ? 0 : 1;
    if (aNull !== bNull) return aNull - bNull;

    if (a.link.last_checked_at && b.link.last_checked_at) {
      const timeDiff =
        new Date(a.link.last_checked_at).getTime() -
        new Date(b.link.last_checked_at).getTime();
      if (timeDiff !== 0) return timeDiff;
    }

    return a.index - b.index;
  });

  const sortedLinks = eligible.map((item) => item.link);
  const batch = sortedLinks.slice(0, safeLimit);

  const totalPendingBeforeRun = sortedLinks.filter(
    (l) => l.status === "pending"
  ).length;
  const pendingInBatch = batch.filter((l) => l.status === "pending").length;

  return {
    batch,
    totalEligible: sortedLinks.length,
    totalPendingBeforeRun,
    remainingPendingAfterBatch: Math.max(
      0,
      totalPendingBeforeRun - pendingInBatch
    ),
    waitingRetryCount,
  };
}
