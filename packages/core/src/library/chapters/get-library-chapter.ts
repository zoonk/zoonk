import "server-only";
import { prisma, related } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import {
  getCourseCacheTag,
  getLibraryChapterCacheTag,
  getLibraryLessonCacheTag,
} from "../../cache/tags";
import { canViewLibraryRow, filterVisibleLibraryRows } from "../_utils/library-visibility";
import { LESSON_COLUMNS } from "../lessons/lesson-columns";
import { getDefaultLessonMinutes } from "../lessons/lesson-minutes";

async function getCachedLibraryChapter(chapterId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getLibraryChapterCacheTag(chapterId));

  const chapter = await prisma.orm.public.Chapter.where({ id: chapterId })
    .include("homeCourse", (course) => course.select("id", "language", "slug", "title"))
    .include("lessons", (placements) =>
      placements
        .orderBy((placement) => placement.position.asc())
        .include("lesson", (lesson) => lesson.select(...LESSON_COLUMNS)),
    )
    .first();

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
    chapter.lessons.map(({ lesson: placed, position }) => {
      const lesson = related(placed);
      return { ...lesson, estimatedMinutes: getDefaultLessonMinutes(lesson), position };
    }),
    "lesson",
  );

  return { ...chapter, lessons };
}
