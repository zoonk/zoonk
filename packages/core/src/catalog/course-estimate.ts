import "server-only";
import { prisma } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { getCourseCacheTag, getCourseCurriculumCacheTag } from "../cache/tags";
import { loadCourseOutline } from "../goals/_utils/course-outline";

export async function estimateCoursePath(courseId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId), getCourseCurriculumCacheTag(courseId));

  const course = await prisma.course.findFirst({
    select: { id: true },
    where: { id: courseId, isPublished: true, visibility: "public" },
  });

  if (!course) {
    return null;
  }

  const chapters = await loadCourseOutline({ courseId, userId: null });

  return {
    chapters: chapters.map(({ chapterId, lessonIds }) => ({
      chapterId,
      lessons: new Set(lessonIds).size,
    })),
    lessons: new Set(chapters.flatMap(({ lessonIds }) => lessonIds)).size,
  };
}
