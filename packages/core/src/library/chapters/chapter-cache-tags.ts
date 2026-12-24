import "server-only";
import { prisma } from "@zoonk/db";
import { getCourseCurriculumCacheTag, getLibraryChapterCacheTag } from "../../cache/tags";

/** Tag outlines by course: Next.js limits entries to 128 tags, fewer than a course may have chapters. */
export async function getChapterCacheTags(chapterId: string): Promise<string[]> {
  const placements = await prisma.orm.public.CourseChapter.where({ chapterId })
    .select("courseId")
    .all();

  return [
    getLibraryChapterCacheTag(chapterId),
    ...placements.map((placement) => getCourseCurriculumCacheTag(placement.courseId)),
  ];
}

export async function getLessonOutlineCacheTags(lessonId: string): Promise<string[]> {
  const placements = await prisma.orm.public.CourseChapter.where((row) =>
    row.chapter.some((chapter) => chapter.lessons.some((lesson) => lesson.lessonId.eq(lessonId))),
  )
    .select("courseId")
    .all();

  return placements.map((placement) => getCourseCurriculumCacheTag(placement.courseId));
}
