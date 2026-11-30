import "server-only";
import { prisma } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type LessonRedo } from "../planner/plan-state";

export async function loadLessonRedoLessons(redos: readonly LessonRedo[], userId: string) {
  if (redos.length === 0) {
    return [];
  }

  return prisma.lesson.findMany({
    select: { canDo: true, id: true, skills: { select: { skillId: true } }, title: true },
    where: {
      ...libraryRowsVisibleTo(userId),
      contentStatus: "completed",
      id: { in: redos.map((redo) => redo.lessonId) },
      setAsideAt: null,
      steps: { some: CURRENT_STEPS },
    },
  });
}
