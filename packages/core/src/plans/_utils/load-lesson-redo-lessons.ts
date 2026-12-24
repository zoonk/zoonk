import "server-only";
import { and, prisma } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type LessonRedo } from "../path/plan-state";

export async function loadLessonRedoLessons(redos: readonly LessonRedo[], userId: string) {
  if (redos.length === 0) {
    return [];
  }

  return prisma.orm.public.Lesson.where(libraryRowsVisibleTo(userId))
    .where((row) =>
      and(
        row.contentStatus.eq("completed"),
        row.id.in(redos.map((redo) => redo.lessonId)),
        row.setAsideAt.isNull(),
        row.steps.some(CURRENT_STEPS),
      ),
    )
    .select("canDo", "id", "title")
    .include("skills", (skills) => skills.select("skillId"))
    .all();
}
