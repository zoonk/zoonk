import { toMinutes } from "../../sessions/block-minutes";
import { listLessonRedoDates, readLessonRedos } from "../_utils/lesson-redos";
import { toIsoDate } from "./plan-calendar";
import { type LessonRedo, type PlanSettings } from "./plan-state";
import { type PlanDay } from "./schedule-units";

export function reserveLessonRedoTime({
  days,
  settings,
}: {
  days: PlanDay[];
  settings: Pick<PlanSettings, "lessonRedos" | "writingSchedule">;
}): { days: PlanDay[]; dates: ReadonlyMap<string, string>; unscheduled: LessonRedo[] } {
  const entries = readLessonRedos(settings);

  if (entries.length === 0) {
    return { dates: new Map(), days, unscheduled: [] };
  }

  const writingTests = new Set(
    settings.writingSchedule?.flatMap(({ date, test }) => (test ? [date] : [])),
  );

  const dates = listLessonRedoDates({
    days: days.map(({ date, shape }) => {
      const day = toIsoDate(date);
      return { day, shape: writingTests.has(day) ? { ...shape, open: false } : shape };
    }),
    redos: entries.map(({ scheduledFor: _previous, ...redo }) => redo),
  });

  const totals = new Map<string, number>();

  for (const redo of entries) {
    const date = redo.status === "done" ? redo.completedOn : dates.get(redo.id);

    if (date) {
      totals.set(date, (totals.get(date) ?? 0) + toMinutes(redo.minutes));
    }
  }

  const reserved = days.map((day) => {
    const minutes = totals.get(toIsoDate(day.date)) ?? 0;

    return minutes > 0
      ? { ...day, shape: { ...day.shape, reserved: (day.shape.reserved ?? 0) + minutes } }
      : day;
  });

  return {
    dates,
    days: reserved,
    unscheduled: entries.filter((redo) => redo.status === "pending" && !dates.has(redo.id)),
  };
}
