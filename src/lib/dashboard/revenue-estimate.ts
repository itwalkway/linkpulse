export const REVENUE_RISK_STATUSES = new Set([
  "confirmed_broken",
  "suspect_fail",
  "soft_404",
  "param_dropped",
  "special_rot",
]);

export const COLD_START_MIN_DELTA_VIEWS = 50;

export interface RevenueRiskItem {
  status: string;
  combinedViews: number;
  combinedVelocity30d: number;
}

export interface RevenueRiskEstimate {
  affectedIssueCount: number;
  affectedDeltaViews: number;
  affectedTotalViews: number;
  isColdStart: boolean;
  estimatedMonthlyClicks: number;
  estimatedMonthlyRevenue: number;
}

/**
 * Computes illustrative monthly clicks & revenue at risk from editable CTR (%)
 * and EPC ($). Excludes `needs_manual_check` and non-broken warnings.
 */
export function computeRevenueRiskEstimate(
  items: readonly RevenueRiskItem[],
  ctrPercent: number,
  epcDollars: number
): RevenueRiskEstimate {
  const riskItems = items.filter((item) =>
    REVENUE_RISK_STATUSES.has(item.status)
  );

  const affectedDeltaViews = riskItems.reduce(
    (sum, item) => sum + Math.max(0, item.combinedVelocity30d),
    0
  );
  const affectedTotalViews = riskItems.reduce(
    (sum, item) => sum + Math.max(0, item.combinedViews),
    0
  );

  const isColdStart = affectedDeltaViews < COLD_START_MIN_DELTA_VIEWS;
  const safeCtr = Math.max(0, ctrPercent);
  const safeEpc = Math.max(0, epcDollars);

  const estimatedMonthlyClicks = isColdStart
    ? 0
    : Math.round((affectedDeltaViews * safeCtr) / 100);
  const estimatedMonthlyRevenue = isColdStart
    ? 0
    : Number((estimatedMonthlyClicks * safeEpc).toFixed(2));

  return {
    affectedIssueCount: riskItems.length,
    affectedDeltaViews,
    affectedTotalViews,
    isColdStart,
    estimatedMonthlyClicks,
    estimatedMonthlyRevenue,
  };
}
