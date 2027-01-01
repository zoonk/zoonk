import {
  getContributionCalendarDateKey,
  getContributionCalendarDates,
} from "@zoonk/utils/contribution-calendar";
import { projectEnergyTimeline } from "./_utils/energy-timeline";
import { type EnergyCursor, type EnergyData, type EnergyDay, MAX_ENERGY } from "./energy";

/** Today hasn't ended, so it has the learner's current Energy, studied yet or not. */
function buildEnergyDays({
  currentEnergy,
  endDate,
  projectedDays,
  startDate,
}: {
  currentEnergy: number;
  endDate: Date;
  projectedDays: EnergyCursor[];
  startDate: Date;
}): EnergyDay[] {
  const energyByDate = new Map(
    [...projectedDays, { date: endDate, energyAtEnd: currentEnergy }].map(
      (day) => [getContributionCalendarDateKey(day.date), day.energyAtEnd] as const,
    ),
  );

  return getContributionCalendarDates({ endDate, startDate }).map((date) => ({
    date,
    energy: energyByDate.get(getContributionCalendarDateKey(date)) ?? null,
  }));
}

/** Only stored completion rows can reach maximum Energy; synthetic gap days always decay. */
function getFullEnergyDays(rows: EnergyCursor[]): number {
  return rows.filter((row) => row.energyAtEnd >= MAX_ENERGY).length;
}

export function buildEnergyData({
  currentEnergy,
  endDate,
  rows,
  startDate,
}: {
  currentEnergy: number;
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
    currentEnergy,
    days: buildEnergyDays({
      currentEnergy,
      endDate,
      projectedDays: projection.visibleDays,
      startDate,
    }),
    insights:
      projection.averageEnergy === null
        ? null
        : { averageEnergy: projection.averageEnergy, fullEnergyDays: getFullEnergyDays(rows) },
  };
}
