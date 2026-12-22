import "server-only";
import { prisma } from "@zoonk/db";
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

  const chapter = await prisma.chapter.findUnique({
    include: {
      homeCourse: { select: { id: true, language: true, slug: true, title: true } },
      lessons: {
        include: { lesson: { omit: { spec: true, summary: true } } },
        orderBy: { position: "asc" },
      },
    },
    where: { id: chapterId },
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
