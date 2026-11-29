import { toMinutes } from "../../sessions/block-minutes";
import { listLessonRedoDates, readLessonRedos } from "../_utils/lesson-redos";
import { toIsoDate } from "./plan-calendar";
import { type LessonRedo, type PlanSettings } from "./plan-state";
import { type PlanDay } from "./schedule-units";

export function listPlannerRedoDates({
  days,
  settings,
}: {
  days: PlanDay[];
  settings: Pick<PlanSettings, "lessonRedos" | "writingSchedule">;
}) {
  return listLessonRedoDates({
    days: days.map(({ date, shape }) => ({
      day: toIsoDate(date),
      minutes: shape.minutes,
      replacesDay: shape.events.some((event) => event.replacesDay),
    })),
    settings,
  });
}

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

  const schedule = listPlannerRedoDates({ days, settings });
  const totals = new Map<string, number>();

  for (const redo of entries) {
    const date = redo.status === "done" ? redo.completedOn : schedule.get(redo.id);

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
    days: reserved,
    unscheduled: entries.filter((redo) => redo.status === "pending" && !schedule.has(redo.id)),
  };
}
