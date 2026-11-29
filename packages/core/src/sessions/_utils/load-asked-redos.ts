import "server-only";
import { readLessonRedos } from "../../plans/_utils/lesson-redos";
import { loadLessonRedoLessons } from "../../plans/_utils/load-lesson-redo-lessons";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { type PlanSettings } from "../../plans/planner/plan-state";
import { toMinutes } from "../block-minutes";
import { toBlockPayload } from "../block-payload";
import { type AskedRedos } from "./asked-redo-blocks";

export async function loadAskedRedos({
  date,
  items,
  settings,
  userId,
}: {
  date: Date;
  items: AskedRedos["items"];
  settings: PlanSettings;
  userId: string;
}): Promise<AskedRedos | undefined> {
  const day = toIsoDate(date);
  const redos = readLessonRedos(settings);
  const due = redos.filter((redo) => redo.status === "pending" && redo.from <= day);
  const done = redos.filter((redo) => redo.status === "done" && redo.completedOn === day);
  const rows = await loadLessonRedoLessons(due, userId);
  const lessons = new Map(rows.map((row) => [row.id, row]));

  const pending = due.flatMap((redo): AskedRedos["entries"] => {
    const lesson = lessons.get(redo.lessonId);

    return lesson
      ? [
          {
            ...redo,
            block: {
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
          },
        ]
      : [];
  });

  return pending.length > 0
    ? { day, entries: [...done, ...pending], items, writingSchedule: settings.writingSchedule }
    : undefined;
}
