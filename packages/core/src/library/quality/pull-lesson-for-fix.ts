import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { markPlansReadingLesson } from "../lessons/_utils/mark-lesson-plans";

class LessonPullLostError extends Error {
  override name = "LessonPullLostError";
}

export async function pullLessonForFix(lessonId: string): Promise<boolean> {
  const { data: pulled, error } = await safeAsync(() =>
    prisma.$transaction(async (tx) => {
      const current = await tx.lesson.findFirst({
        include: { skills: { select: { skillId: true } } },
        omit: { spec: true, summary: true },
        where: { contentStatus: "completed", id: lessonId },
      });

      if (!current) {
        return false;
      }

      await markPlansReadingLesson(tx, current);

      const { count } = await tx.lesson.updateMany({
        data: { contentStatus: "failed" },
        where: { contentStatus: "completed", id: lessonId },
      });

      if (count === 0) {
        throw new LessonPullLostError();
      }

      return true;
    }),
  );

  if (error instanceof LessonPullLostError) {
    return false;
  }

  if (error) {
    throw error;
  }

  if (pulled) {
    await revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  }

  return pulled;
}
