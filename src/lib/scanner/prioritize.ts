export interface PrioritizableLink {
  status: string;
  is_monitored: boolean;
  is_ignored: boolean;
  fixed_at?: string | null;
  last_checked_at?: string | null;
}

export interface PrioritizedLinkBatch<T extends PrioritizableLink> {
  batch: T[];
  totalEligible: number;
  totalPendingBeforeRun: number;
  remainingPendingAfterBatch: number;
}

/**
 * Filter and sort monitored links so `pending` links run first, followed by
 * unchecked (`last_checked_at == null`) and oldest-checked links ascending.
 */
export function prioritizeLinksForCheck<T extends PrioritizableLink>(
  links: T[],
  limit = 30
): PrioritizedLinkBatch<T> {
  const safeLimit = Math.max(0, limit);

  const eligible = links
    .map((link, index) => ({ link, index }))
    .filter(
      ({ link }) =>
        link.is_monitored &&
        !link.is_ignored &&
        (link.fixed_at === null || link.fixed_at === undefined) &&
        link.status !== "format_typo"
    );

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
  };
}
