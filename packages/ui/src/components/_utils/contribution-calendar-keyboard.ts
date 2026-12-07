import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { type ChartPointNavigation, getChartPointTargetIndex } from "./chart-inspector-keyboard";

/** The calendar's DOM is column-major: one index moves a weekday, seven move a week. */
export function getContributionCalendarTargetIndex({
  currentIndex,
  key,
  totalPoints,
}: ChartPointNavigation): number | null {
  const weekdayIndex = currentIndex % DAYS_PER_WEEK;

  if (key === "ArrowUp") {
    return weekdayIndex === 0 ? currentIndex : currentIndex - 1;
  }

  if (key === "ArrowDown") {
    const targetIndex = currentIndex + 1;

    return weekdayIndex === DAYS_PER_WEEK - 1 || targetIndex >= totalPoints
      ? currentIndex
      : targetIndex;
  }

  if (key === "ArrowLeft") {
    return currentIndex < DAYS_PER_WEEK ? currentIndex : currentIndex - DAYS_PER_WEEK;
  }

  if (key === "ArrowRight") {
    const targetIndex = currentIndex + DAYS_PER_WEEK;

    return targetIndex >= totalPoints ? currentIndex : targetIndex;
  }

  return getChartPointTargetIndex({ currentIndex, key, totalPoints });
}
