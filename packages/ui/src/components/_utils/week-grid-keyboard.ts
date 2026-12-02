import { type ChartPointNavigation, getChartPointTargetIndex } from "./chart-inspector-keyboard";

const DAYS_PER_WEEK = 7;

/** The grid's days run in rows: one index moves a day, seven move a week. */
export function getWeekGridTargetIndex({
  currentIndex,
  key,
  totalPoints,
}: ChartPointNavigation): number | null {
  if (key === "ArrowUp") {
    return currentIndex < DAYS_PER_WEEK ? currentIndex : currentIndex - DAYS_PER_WEEK;
  }

  if (key === "ArrowDown") {
    const targetIndex = currentIndex + DAYS_PER_WEEK;
    return targetIndex >= totalPoints ? currentIndex : targetIndex;
  }

  return getChartPointTargetIndex({ currentIndex, key, totalPoints });
}
