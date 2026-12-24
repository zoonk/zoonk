import "server-only";
import { prisma } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG, getLibraryLessonCacheTag } from "../../cache/tags";
import { CURRENT_STEPS } from "./lesson-versions";

export type WrittenLesson = {
  id: string;
  minutes: number;
  stage: ContentStage | null;
  title: string;
};

/** The lessons of these that can be opened, in the order given. */
export async function listWrittenLessons(lessonIds: string[]): Promise<WrittenLesson[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG, ...lessonIds.map((id) => getLibraryLessonCacheTag(id)));

  if (lessonIds.length === 0) {
    return [];
  }

  const lessons = await prisma.lesson.findMany({
    select: { estimatedMinutes: true, id: true, stage: true, title: true },
    where: { contentStatus: "completed", id: { in: lessonIds }, steps: { some: CURRENT_STEPS } },
  });

  return lessonIds.flatMap((id) => {
    const lesson = lessons.find((one) => one.id === id);
    return lesson ? [{ ...lesson, minutes: lesson.estimatedMinutes }] : [];
  });
}
