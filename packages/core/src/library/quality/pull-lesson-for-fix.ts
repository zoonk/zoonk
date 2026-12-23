import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";

export async function pullLessonForFix(lessonId: string): Promise<boolean> {
  const { count } = await prisma.lesson.updateMany({
    data: { contentStatus: "failed" },
    where: { contentStatus: "completed", id: lessonId },
  });

  if (count === 0) {
    return false;
  }

  revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  return true;
}
