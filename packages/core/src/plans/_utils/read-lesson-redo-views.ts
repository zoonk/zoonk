import "server-only";
import { getGoalDayMinutes } from "../../sessions/_utils/day-minutes";
import { isMockOnlyDay } from "../../sessions/_utils/day-mock";
import { addDays, fromIsoDate, toIsoDate } from "../planner/plan-calendar";
import { MAX_PLAN_DAYS } from "../target-date-range";
import { listLessonRedoDates, readLessonRedos } from "./lesson-redos";
import { loadLessonRedoLessons } from "./load-lesson-redo-lessons";
import { type PlanContext } from "./plan-context";

export async function readLessonRedoViews({ goal, items, state, today }: PlanContext) {
  const { settings } = state;
  const redos = readLessonRedos(settings);
  const pending = redos.filter((redo) => redo.status === "pending");

  if (pending.length === 0) {
    return [];
  }

  const rows = await loadLessonRedoLessons(pending, goal.userId);
  const lessons = new Map(rows.map((lesson) => [lesson.id, lesson.title]));

  const [first] = pending.map((redo) => redo.from).toSorted();
  const start = first && first > toIsoDate(today) ? fromIsoDate(first) : today;

  const mocks = new Set(
    items.flatMap((item) =>
      item.kind === "mock" && item.scheduledFor ? [toIsoDate(item.scheduledFor)] : [],
    ),
  );

  const writingTests = new Set(
    settings.writingSchedule?.flatMap(({ date, test }) => (test ? [date] : [])),
  );

  function* availableDays() {
    for (let index = 0; index < MAX_PLAN_DAYS; index += 1) {
      const date = addDays(start, index);
      const label = toIsoDate(date);

      if (
        getGoalDayMinutes({ date, goal, planSettings: settings }) > 0 &&
        !writingTests.has(label) &&
        !isMockOnlyDay({
          goal,
          hasMock: mocks.has(label),
          items,
          planSettings: settings,
          today: date,
        })
      ) {
        yield label;
      }

      if (goal.targetDate && date >= goal.targetDate && !settings.fullCourse) {
        break;
      }
    }
  }

  const dates = listLessonRedoDates({ days: availableDays(), redos });

  return pending.flatMap((redo) => {
    const lessonTitle = lessons.get(redo.lessonId);

    return lessonTitle
      ? [{ date: dates.get(redo.id) ?? null, id: redo.id, lessonId: redo.lessonId, lessonTitle }]
      : [];
  });
}
