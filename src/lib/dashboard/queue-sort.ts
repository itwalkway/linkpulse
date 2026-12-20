export const DASHBOARD_SEVERITY_RANK: Record<string, number> = {
  confirmed_broken: 0,
  suspect_fail: 0,
  soft_404: 0,
  param_dropped: 1,
  special_rot: 1,
  redirect_changed: 2,
  format_typo: 3,
  needs_manual_check: 4,
};

export interface SortableQueueItem {
  status: string;
  combinedViews: number;
  combinedVelocity30d: number;
}

export function sortFixQueueItems<T extends SortableQueueItem>(
  items: T[],
  sortBy: "views" | "velocity"
): T[] {
  return [...items].sort((a, b) => {
    const rankA = DASHBOARD_SEVERITY_RANK[a.status] ?? 9;
    const rankB = DASHBOARD_SEVERITY_RANK[b.status] ?? 9;
    if (rankA !== rankB) return rankA - rankB;

    if (sortBy === "velocity") {
      return b.combinedVelocity30d - a.combinedVelocity30d;
    }
    return b.combinedViews - a.combinedViews;
  });
}
