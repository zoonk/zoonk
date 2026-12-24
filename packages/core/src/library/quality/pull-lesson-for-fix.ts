import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";

export async function pullLessonForFix(lessonId: string): Promise<boolean> {
  const count = await prisma.orm.public.Lesson.where({
    contentStatus: "completed",
    id: lessonId,
  }).updateAndCount({ contentStatus: "failed" });

  if (count === 0) {
    return false;
  }

  revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  return true;
}
