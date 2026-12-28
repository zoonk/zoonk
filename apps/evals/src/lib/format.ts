import { type LatencyBudget } from "./types";

export function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function formatSeconds(value: number): string {
  return `${value.toFixed(2)}s`;
}

export function formatDollars(value: number | null): string {
  if (value === null) {
    return "—";
  }

  return value >= 1 ? `$${value.toFixed(2)}` : `$${value.toFixed(4)}`;
}

export function formatRunPrice({
  costPer1000Runs,
  pricedOnSeat,
}: {
  costPer1000Runs: number | null;
  pricedOnSeat: boolean;
}): string {
  return `${formatDollars(costPer1000Runs)}${pricedOnSeat ? " at seat" : ""}`;
}

export function formatLatencyBudget(budget: LatencyBudget): string {
  return `p50 ≤ ${formatSeconds(budget.p50)}, p95 ≤ ${formatSeconds(budget.p95)}`;
}

export function formatLatencyVerdict({
  meetsBudget,
  nearBudget,
}: {
  meetsBudget: boolean | null;
  nearBudget: boolean;
}): string {
  if (meetsBudget === null) {
    return "—";
  }

  const verdict = meetsBudget ? "meets" : "over";
  return nearBudget ? `${verdict}, near: sample more cases` : verdict;
}

/** A wait measured at another tier than production's names that tier. */
export function formatMeasuredSeconds(
  latency: { measuredAt?: string; p50: number; p95: number } | null,
  percentile: "p50" | "p95",
): string {
  if (!latency) {
    return "—";
  }

  const seconds = formatSeconds(latency[percentile]);
  return latency.measuredAt ? `${seconds} at ${latency.measuredAt}` : seconds;
}
