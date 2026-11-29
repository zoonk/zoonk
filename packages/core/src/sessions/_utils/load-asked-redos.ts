import "server-only";
import { getDueLessonRedos, readLessonRedos } from "../../plans/_utils/lesson-redos";
import { loadLessonRedoLessons } from "../../plans/_utils/load-lesson-redo-lessons";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { type ExistingPlanItem } from "../../plans/planner/plan-items";
import { type PlanSettings } from "../../plans/planner/plan-state";
import { toMinutes } from "../block-minutes";
import { toBlockPayload } from "../block-payload";
import { type PlannedBlock } from "../session-builder";

export async function loadAskedRedos({
  date,
  dailyMinutes,
  items,
  mockReplacesDay,
  settings,
  userId,
}: {
  date: Date;
  dailyMinutes: number;
  items: readonly Pick<ExistingPlanItem, "lessonId" | "status">[];
  mockReplacesDay?: boolean;
  settings: PlanSettings;
  userId: string;
}): Promise<PlannedBlock[]> {
  const redos = readLessonRedos(settings);

  if (redos.length === 0 || dailyMinutes <= 0 || mockReplacesDay) {
    return [];
  }

  const pending = new Set(
    items.flatMap(({ lessonId, status }) => (lessonId && status === "todo" ? [lessonId] : [])),
  );

  const due = getDueLessonRedos({
    day: toIsoDate(date),
    redos: redos.filter((redo) => !pending.has(redo.lessonId)),
  });

  const rows = await loadLessonRedoLessons(due, userId);
  const lessons = new Map(rows.map((row) => [row.id, row]));

  return due.flatMap((redo): PlannedBlock[] => {
    const lesson = lessons.get(redo.lessonId);

    return lesson
      ? [
          {
            canDo: lesson.canDo,
            estimatedMinutes: toMinutes(redo.minutes),
            kind: "learn",
            lessonId: lesson.id,
            payload: toBlockPayload({
              lessonRedoId: redo.id,
              returning: "asked",
              skillIds: lesson.skills.map(({ skillId }) => skillId),
              title: lesson.title,
            }),
          },
        ]
      : [];
  });
}
