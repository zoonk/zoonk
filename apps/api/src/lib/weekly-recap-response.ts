import { type getStudiedWeeklyRecap } from "@zoonk/core/milestones/get-weekly-recap";
import { serializeMilestone } from "@zoonk/core/sessions/completion-contract";
import { toIsoDay } from "@zoonk/utils/calendar-day";

type WeeklyRecap = Extract<
  Awaited<ReturnType<typeof getStudiedWeeklyRecap>>,
  { status: "ready" }
>["recap"];

function serializeWeekNumbers(week: WeeklyRecap["week"]) {
  return { ...week, daysStudied: week.daysStudied.map((date) => toIsoDay(date)) };
}

export function serializeWeeklyRecap(recap: WeeklyRecap) {
  return {
    ...recap,
    badges: recap.badges.map((badge) => serializeMilestone(badge)),
    days: recap.days.map((day) => ({ ...day, date: toIsoDay(day.date) })),
    lastWeek: serializeWeekNumbers(recap.lastWeek),
    turnaround: recap.turnaround
      ? {
          ...recap.turnaround,
          points: recap.turnaround.points.map((point) => ({
            ...point,
            date: toIsoDay(point.date),
          })),
          rememberedOn: recap.turnaround.rememberedOn.map((date) => toIsoDay(date)),
        }
      : null,
    week: serializeWeekNumbers(recap.week),
    weekEnd: toIsoDay(recap.weekEnd),
    weekStart: toIsoDay(recap.weekStart),
  };
}
