import { type getStudiedWeeklyRecap } from "@zoonk/core/milestones/get-weekly-recap";
import { serializeMilestone } from "@zoonk/core/sessions/completion-contract";
import { serializeLogicalDate } from "./progress-serializers";

type WeeklyRecap = Extract<
  Awaited<ReturnType<typeof getStudiedWeeklyRecap>>,
  { status: "ready" }
>["recap"];

function serializeWeekNumbers(week: WeeklyRecap["week"]) {
  return { ...week, daysStudied: week.daysStudied.map((date) => serializeLogicalDate(date)) };
}

export function serializeWeeklyRecap(recap: WeeklyRecap) {
  return {
    ...recap,
    badges: recap.badges.map((badge) => serializeMilestone(badge)),
    days: recap.days.map((day) => ({ ...day, date: serializeLogicalDate(day.date) })),
    lastWeek: serializeWeekNumbers(recap.lastWeek),
    turnaround: recap.turnaround
      ? {
          ...recap.turnaround,
          points: recap.turnaround.points.map((point) => ({
            ...point,
            date: serializeLogicalDate(point.date),
          })),
          rememberedOn: recap.turnaround.rememberedOn.map((date) => serializeLogicalDate(date)),
        }
      : null,
    week: serializeWeekNumbers(recap.week),
    weekEnd: serializeLogicalDate(recap.weekEnd),
    weekStart: serializeLogicalDate(recap.weekStart),
  };
}
