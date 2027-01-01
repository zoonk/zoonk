import {
  getContributionCalendarDateKey,
  getContributionCalendarDates,
} from "@zoonk/utils/contribution-calendar";
import { projectEnergyTimeline } from "./_utils/energy-timeline";
import {
  type EnergyCursor,
  type EnergyData,
  type EnergyDay,
  MAX_ENERGY,
  MIN_ENERGY,
} from "./energy";

/** Today hasn't ended, so it has the learner's current Energy, studied yet or not. */
function buildEnergyDays({
  currentEnergy,
  endDate,
  projectedDays,
  startDate,
}: {
  currentEnergy: number | null;
  endDate: Date;
  projectedDays: EnergyCursor[];
  startDate: Date;
}): EnergyDay[] {
  const energyByDate = new Map<string, number | null>([
    ...projectedDays.map(
      (day) => [getContributionCalendarDateKey(day.date), day.energyAtEnd] as const,
    ),
    [getContributionCalendarDateKey(endDate), currentEnergy],
  ]);

  return getContributionCalendarDates({ endDate, startDate }).map((date) => ({
    date,
    energy: energyByDate.get(getContributionCalendarDateKey(date)) ?? null,
  }));
}

/**
 * Every day that reads 100% once rounded, as its square on the calendar does. Only a stored row can
 * be one, since a day without study always loses Energy, and today, which has the current Energy.
 */
function getFullEnergyDays({
  currentEnergy,
  endDate,
  rows,
}: {
  currentEnergy: number | null;
  endDate: Date;
  rows: EnergyCursor[];
}): number {
  const past = rows.filter((row) => row.date < endDate).map((row) => row.energyAtEnd);

  return [...past, currentEnergy ?? MIN_ENERGY].filter((energy) => Math.round(energy) >= MAX_ENERGY)
    .length;
}

export function buildEnergyData({
  currentEnergy,
  endDate,
  rows,
  startDate,
}: {
  /** None before the learner's first activity. */
  currentEnergy: number | null;
  endDate: Date;
  rows: EnergyCursor[];
  startDate: Date;
}): EnergyData {
  const projection = projectEnergyTimeline({
    cursors: rows,
    targetDate: endDate,
    visibleStartDate: startDate,
  });

  return {
    currentEnergy: currentEnergy ?? MIN_ENERGY,
    days: buildEnergyDays({
      currentEnergy,
      endDate,
      projectedDays: projection.visibleDays,
      startDate,
    }),
    insights:
      projection.averageEnergy === null
        ? null
        : {
            averageEnergy: projection.averageEnergy,
            fullEnergyDays: getFullEnergyDays({ currentEnergy, endDate, rows }),
          },
  };
}
