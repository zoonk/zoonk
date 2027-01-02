import "server-only";
import { db } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG, getLibraryLessonCacheTag } from "../../cache/tags";
import { CURRENT_STEPS } from "./lesson-versions";

/** The bank's questions a lesson asks on its own screens, so nobody asks them again right after it. */
export async function listLessonQuestions(
  lessonIds: string[],
): Promise<{ itemId: string; lessonId: string }[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG, ...lessonIds.map((id) => getLibraryLessonCacheTag(id)));

  const steps =
    lessonIds.length === 0
      ? []
      : await db.query.steps.findMany({
          columns: { itemId: true, lessonId: true },
          where: { ...CURRENT_STEPS, itemId: { isNotNull: true }, lessonId: { in: lessonIds } },
        });

  return steps.flatMap(({ itemId, lessonId }) => (itemId ? [{ itemId, lessonId }] : []));
}
