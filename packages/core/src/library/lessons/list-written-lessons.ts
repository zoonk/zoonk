import "server-only";
import { db } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG, getLibraryLessonCacheTag } from "../../cache/tags";
import { type LessonIcon } from "../icons/lesson-icon-contract";
import { loadLessonCovers } from "./lesson-covers";
import { CURRENT_STEPS } from "./lesson-versions";

export type WrittenLesson = {
  id: string;
  minutes: number;
  picture: LessonIcon | null;
  stage: ContentStage | null;
  title: string;
};

/** The same lessons in the order their chapters teach them, and whatever is in none at the end. */
export async function sortByTeaching(lessonIds: readonly string[]): Promise<string[]> {
  const placed = await db.query.chapterLessons.findMany({
    columns: { lessonId: true },
    // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
    orderBy: { chapter: { createdAt: "asc" }, position: "asc" },
    where: { lessonId: { in: [...lessonIds] } },
  });

  return [...new Set([...placed.map(({ lessonId }) => lessonId), ...lessonIds])];
}

/** The lessons of these that can be opened, in the order given. Only one language's when it's said. */
export async function listWrittenLessons(
  lessonIds: string[],
  language?: string,
): Promise<WrittenLesson[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG, ...lessonIds.map((id) => getLibraryLessonCacheTag(id)));

  if (lessonIds.length === 0) {
    return [];
  }

  const [lessons, covers] = await Promise.all([
    db.query.lessons.findMany({
      columns: { estimatedMinutes: true, id: true, stage: true, title: true },
      where: {
        contentStatus: "completed",
        id: { in: [...lessonIds] },
        steps: CURRENT_STEPS,
        ...(language && { language }),
      },
    }),
    loadLessonCovers({ lessonIds }),
  ]);

  return lessonIds.flatMap((id) => {
    const lesson = lessons.find((one) => one.id === id);

    return lesson
      ? [{ ...lesson, minutes: lesson.estimatedMinutes, picture: covers.get(id)?.picture ?? null }]
      : [];
  });
}
