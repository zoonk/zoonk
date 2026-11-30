import { type Goal, type PlanItem } from "@zoonk/db";
import { isMockOnlyDay } from "../../sessions/_utils/day-mock";
import { MAX_PLAN_DAYS } from "../target-date-range";
import { addDays, getPlanCalendar, toIsoDate } from "./plan-calendar";
import { WEEKLY_CHECKPOINT_MINUTES, getExamDayRules, getPlannedMinutes } from "./plan-days";
import { type PlanPhase, type PlanSettings } from "./plan-state";
import { type LessonCapacityShape } from "./schedule-units";

type CalendarItem = Pick<PlanItem, "kind" | "scheduledFor" | "status"> & {
  minutes?: number | null;
};

export type SavedRedoCalendar = {
  goal: Pick<Goal, "dailyMinutes" | "kind" | "targetDate">;
  items: readonly CalendarItem[];
  phases: readonly PlanPhase[];
  settings: PlanSettings;
};

export function* listSavedRedoDays({
  goal,
  items,
  phases,
  settings,
  start,
}: SavedRedoCalendar & { start: Date }) {
  const events = Map.groupBy(
    items.filter(
      ({ kind, scheduledFor, status }) =>
        (kind === "checkpoint" || kind === "mock" || kind === "boss") &&
        scheduledFor &&
        status !== "skipped",
    ),
    ({ scheduledFor }) => scheduledFor?.getTime(),
  );

  const calendar = getPlanCalendar({ dailyMinutes: goal.dailyMinutes, settings });
  const exam = getExamDayRules({ isExam: goal.kind === "exam", settings });
  const finalStretch = phases.find(({ kind }) => kind === "finalStretch");
  const writing = new Map(settings.writingSchedule?.map((entry) => [entry.date, entry]));

  for (let index = 0; index < MAX_PLAN_DAYS; index += 1) {
    const date = addDays(start, index);

    if (goal.targetDate && date >= goal.targetDate && !settings.fullCourse) {
      break;
    }

    const day = toIsoDate(date);
    const fixed = events.get(date.getTime()) ?? [];
    const written = writing.get(day);

    const closed =
      finalStretch?.startDate &&
      finalStretch.endDate &&
      finalStretch.startDate <= day &&
      day <= finalStretch.endDate;

    const mockOnly = isMockOnlyDay({
      goal,
      hasMock: fixed.some(({ kind }) => kind === "mock"),
      items,
      planSettings: settings,
      today: date,
    });

    const shape: LessonCapacityShape = {
      events: fixed.map(({ kind, minutes }) => ({
        minutes: minutes ?? (kind === "checkpoint" ? WEEKLY_CHECKPOINT_MINUTES : 0),
        replacesDay: mockOnly && kind === "mock",
      })),
      minutes: getPlannedMinutes({ calendar, date, exam, targetDate: goal.targetDate }),
      open: !closed && !written?.test,
      share: 1,
      writtenMinutes: written?.minutes,
    };

    yield { day, shape };
  }
}
