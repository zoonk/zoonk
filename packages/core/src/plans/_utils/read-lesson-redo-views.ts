import "server-only";
import { readBlockPayload } from "../../sessions/block-payload";
import { addDays, toIsoDate } from "../planner/plan-calendar";
import { type LessonRedo } from "../planner/plan-state";
import { listSavedRedoDays } from "../planner/saved-redo-days";
import { listLessonRedoDates, readLessonRedos } from "./lesson-redos";
import { loadLessonRedoLessons } from "./load-lesson-redo-lessons";
import { readPlanToday } from "./plan-path-view";
import { type PlanReadContext } from "./plan-read-projection";

function toLessonRedoViews({
  context: {
    goal,
    items,
    phases,
    state: { settings },
    today,
  },
  pending,
  rows,
  todayWork: { blocks, session },
}: {
  context: PlanReadContext;
  pending: readonly LessonRedo[];
  rows: Awaited<ReturnType<typeof loadLessonRedoLessons>>;
  todayWork: Awaited<ReturnType<typeof readPlanToday>>;
}) {
  if (rows.length === 0) {
    return [];
  }

  const lessons = new Map(rows.map((lesson) => [lesson.id, lesson.title]));
  const sessionDay = session?.localDate ?? today;

  const serving = new Set(
    blocks.flatMap((block) =>
      block.status === "skipped" ? [] : (readBlockPayload(block).lessonRedoId ?? []),
    ),
  );

  const dates = listLessonRedoDates({
    days: listSavedRedoDays({
      goal,
      items,
      phases,
      settings,
      start: sessionDay < today ? today : addDays(today, 1),
    }),
    items,
    redos: pending.filter(({ id, lessonId }) => !serving.has(id) && lessons.has(lessonId)),
  });

  return pending.flatMap(({ id, lessonId }) => {
    const lessonTitle = lessons.get(lessonId);
    const date = serving.has(id) ? toIsoDate(sessionDay) : (dates.get(id) ?? null);
    return lessonTitle ? [{ date, id, lessonId, lessonTitle }] : [];
  });
}

export async function readPlanTodayWithRedos(context: PlanReadContext) {
  const pending = readLessonRedos(context.state.settings).filter(
    (redo) => redo.status === "pending",
  );

  const [today, lessons] = await Promise.all([
    readPlanToday({ context }),
    pending.length > 0 ? loadLessonRedoLessons(pending, context.goal.userId) : [],
  ]);

  return [today, toLessonRedoViews({ context, pending, rows: lessons, todayWork: today })] as const;
}
