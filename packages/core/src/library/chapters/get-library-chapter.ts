import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import {
  getCourseCacheTag,
  getLibraryChapterCacheTag,
  getLibraryLessonCacheTag,
} from "../../cache/tags";
import { canViewLibraryRow, filterVisibleLibraryRows } from "../_utils/library-visibility";
import { getDefaultLessonMinutes } from "../lessons/lesson-minutes";

async function getCachedLibraryChapter(chapterId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getLibraryChapterCacheTag(chapterId));

  const chapter = await db.query.chapters.findFirst({
    where: { id: chapterId },
    with: {
      homeCourse: { columns: { id: true, language: true, slug: true, title: true } },
      lessons: {
        orderBy: { position: "asc" },
        with: { lesson: { columns: { spec: false, summary: false } } },
      },
    },
  });

  if (chapter?.homeCourse) {
    cacheTag(getCourseCacheTag(chapter.homeCourse.id));
  }

  if (chapter) {
    cacheTag(...chapter.lessons.map((item) => getLibraryLessonCacheTag(item.lessonId)));
  }

  return chapter;
}

export async function getLibraryChapter({ chapterId }: { chapterId: string }) {
  if (!isUuid(chapterId)) {
    return null;
  }

  const chapter = await getCachedLibraryChapter(chapterId);

  if (!chapter || !(await canViewLibraryRow(chapter, "chapter"))) {
    return null;
  }

  const lessons = await filterVisibleLibraryRows(
    chapter.lessons.map(({ lesson, position }) => ({
      ...lesson,
      estimatedMinutes: getDefaultLessonMinutes(lesson),
      position,
    })),
    "lesson",
  );

  return { ...chapter, lessons };
}
