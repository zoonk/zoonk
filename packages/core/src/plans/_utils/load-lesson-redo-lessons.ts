import "server-only";
import { db } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type LessonRedo } from "../path/plan-state";

export async function loadLessonRedoLessons(redos: readonly LessonRedo[], userId: string) {
  if (redos.length === 0) {
    return [];
  }

  return db.query.lessons.findMany({
    columns: { canDo: true, id: true, title: true },
    where: {
      ...libraryRowsVisibleTo(userId),
      contentStatus: "completed",
      id: { in: redos.map((redo) => redo.lessonId) },
      setAsideAt: { isNull: true },
      steps: CURRENT_STEPS,
    },
    with: { skills: { columns: { skillId: true } } },
  });
}
