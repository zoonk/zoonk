import { type getStudiedWeeklyRecap } from "@zoonk/core/milestones/get-weekly-recap";
import { serializeMilestone } from "@zoonk/core/sessions/completion-contract";

const LOGICAL_DATE_LENGTH = 10;

/** Learner-local dates are stored as UTC-midnight labels; the API sends them as `YYYY-MM-DD`. */
function toLogicalDate(date: Date): string {
  return date.toISOString().slice(0, LOGICAL_DATE_LENGTH);
}

type WeeklyRecap = Extract<
  Awaited<ReturnType<typeof getStudiedWeeklyRecap>>,
  { status: "ready" }
>["recap"];

function serializeWeekNumbers(week: WeeklyRecap["week"]) {
  return { ...week, daysStudied: week.daysStudied.map((date) => toLogicalDate(date)) };
}

export function serializeWeeklyRecap(recap: WeeklyRecap) {
  return {
    ...recap,
    badges: recap.badges.map((badge) => serializeMilestone(badge)),
    days: recap.days.map((day) => ({ ...day, date: toLogicalDate(day.date) })),
    lastWeek: serializeWeekNumbers(recap.lastWeek),
    turnaround: recap.turnaround
      ? {
          ...recap.turnaround,
          points: recap.turnaround.points.map((point) => ({
            ...point,
            date: toLogicalDate(point.date),
          })),
          rememberedOn: recap.turnaround.rememberedOn.map((date) => toLogicalDate(date)),
        }
      : null,
    week: serializeWeekNumbers(recap.week),
    weekEnd: toLogicalDate(recap.weekEnd),
    weekStart: toLogicalDate(recap.weekStart),
  };
}
