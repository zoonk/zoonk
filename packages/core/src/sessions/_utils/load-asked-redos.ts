import "server-only";
import { getDueLessonRedos, readLessonRedos } from "../../plans/_utils/lesson-redos";
import { loadLessonRedoLessons } from "../../plans/_utils/load-lesson-redo-lessons";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { type PlanSettings } from "../../plans/planner/plan-state";
import { toMinutes } from "../block-minutes";
import { toBlockPayload } from "../block-payload";
import { type PlannedBlock } from "../session-builder";

export async function loadAskedRedos({
  date,
  dailyMinutes,
  mockReplacesDay,
  settings,
  userId,
}: {
  date: Date;
  dailyMinutes: number;
  mockReplacesDay?: boolean;
  settings: PlanSettings;
  userId: string;
}): Promise<PlannedBlock[]> {
  if (dailyMinutes <= 0 || mockReplacesDay) {
    return [];
  }

  const redos = getDueLessonRedos({ day: toIsoDate(date), redos: readLessonRedos(settings) });
  const rows = await loadLessonRedoLessons(redos, userId);
  const lessons = new Map(rows.map((row) => [row.id, row]));

  return redos.flatMap((redo): PlannedBlock[] => {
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
