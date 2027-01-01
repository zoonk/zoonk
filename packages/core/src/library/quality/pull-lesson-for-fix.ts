import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";

export async function pullLessonForFix(lessonId: string): Promise<boolean> {
  const { rowCount } = await db
    .update(tables.lessons)
    .set({ contentStatus: "failed" })
    .where(matching.lessons({ contentStatus: "completed", id: lessonId }));

  if (!rowCount) {
    return false;
  }

  revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  return true;
}
