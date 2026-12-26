import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type RunLatency } from "./eval-tier";
import { type LatencyBudget } from "./types";

function getPercentile(sortedValues: number[], percentile: number): number {
  const rank = Math.ceil((percentile / 100) * sortedValues.length);
  return sortedValues[Math.max(0, rank - 1)] ?? 0;
}

export function summarizeLatency(durationsMs: number[]): { p50: number; p95: number } {
  const sorted = durationsMs.toSorted((a, b) => a - b);

  return {
    p50: getPercentile(sorted, 50) / MS_PER_SECOND,
    p95: getPercentile(sorted, 95) / MS_PER_SECOND,
  };
}

export function meetsLatencyBudget({
  budget,
  latency,
}: {
  budget?: LatencyBudget;
  latency: RunLatency | null;
}): boolean | null {
  if (!budget || !latency) {
    return null;
  }

  if (latency.p50 <= budget.p50 && latency.p95 <= budget.p95) {
    return latency.provesMeet ? true : null;
  }

  return latency.provesMiss ? false : null;
}

/**
 * On saved runs, a sample of 5 to 20 cases agreed with the full set's verdict nearly always for a
 * model well inside or outside the budget, and as rarely as half the time for one within a fifth of
 * it (understand-goal, 19 Dec 2026), so a verdict that close needs more cases.
 */
const NEAR_BUDGET_SHARE = 0.2;

function isNear(value: number, limit: number): boolean {
  return Math.abs(value - limit) <= limit * NEAR_BUDGET_SHARE;
}

export function isNearLatencyBudget({
  budget,
  latency,
}: {
  budget?: LatencyBudget;
  latency: RunLatency | null;
}): boolean {
  if (!budget || !latency) {
    return false;
  }

  return isNear(latency.p50, budget.p50) || isNear(latency.p95, budget.p95);
}
