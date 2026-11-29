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
}): { days: PlanDay[]; unscheduled: LessonRedo[] } {
  const entries = readLessonRedos(settings);

  if (entries.length === 0) {
    return { days, unscheduled: [] };
  }

  const writingTests = new Set(
    settings.writingSchedule?.flatMap(({ date, test }) => (test ? [date] : [])),
  );

  const available = days.flatMap(({ date, shape }) => {
    const label = toIsoDate(date);

    return shape.minutes > 0 &&
      !writingTests.has(label) &&
      !shape.events.some((event) => event.replacesDay)
      ? [label]
      : [];
  });

  const schedule = listLessonRedoDates({ days: available, redos: entries });
  const totals = new Map<string, number>();

  for (const redo of entries) {
    const date = redo.status === "done" ? redo.completedOn : schedule.get(redo.id);

    if (date) {
      totals.set(date, (totals.get(date) ?? 0) + redo.minutes);
    }
  }

  const reserved = days.map((day) => {
    const minutes = totals.get(toIsoDate(day.date)) ?? 0;

    return minutes > 0
      ? { ...day, shape: { ...day.shape, reserved: (day.shape.reserved ?? 0) + minutes } }
      : day;
  });

  return {
    days: reserved,
    unscheduled: entries.filter((redo) => redo.status === "pending" && !schedule.has(redo.id)),
  };
}
