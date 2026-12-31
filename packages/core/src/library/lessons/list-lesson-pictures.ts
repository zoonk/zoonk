import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG, getLibraryLessonCacheTag } from "../../cache/tags";
import { type LessonIcon } from "../icons/lesson-icon-contract";
import { loadLessonCovers } from "./lesson-covers";

/** Each lesson's picture by its id. Pass them in order, so one page asks once. */
export async function listLessonPictures(
  lessonIds: string[],
): Promise<ReadonlyMap<string, LessonIcon | null>> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG, ...lessonIds.map((id) => getLibraryLessonCacheTag(id)));

  const covers = await loadLessonCovers({ lessonIds });
  return new Map([...covers].map(([id, { picture }]) => [id, picture]));
}
