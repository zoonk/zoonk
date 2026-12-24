import "server-only";
import { countRows, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import {
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getLibraryChapterCacheTag,
  getLibraryLessonCacheTag,
} from "../../cache/tags";

/** startChapterId begins Build my plan at the played chapter; null lets normal level/placement choose from the course beginning. */
export type LessonFit = {
  chapter: { id: string; lessonCount: number; lessonNumber: number; title: string };
  course: { id: string; startChapterId: string | null; title: string } | null;
};

async function findHomeCourse({
  chapterId,
  courseId,
}: {
  chapterId: string;
  courseId: string | null;
}): Promise<LessonFit["course"]> {
  if (!courseId) {
    return null;
  }

  cacheTag(getCourseCacheTag(courseId), getCourseCurriculumCacheTag(courseId));

  const [course, first, placed] = await Promise.all([
    prisma.orm.public.Course.where({ id: courseId, isPublished: true, visibility: "public" })
      .select("id", "title")
      .first(),
    prisma.orm.public.CourseChapter.where({ courseId })
      .orderBy([(row) => row.level.asc(), (row) => row.position.asc()])
      .first(),
    countRows(prisma.orm.public.CourseChapter.where({ chapterId, courseId })),
  ]);

  const startsAtChapter = placed > 0 && first?.chapterId !== chapterId;

  return course
    ? { id: course.id, startChapterId: startsAtChapter ? chapterId : null, title: course.title }
    : null;
}

/** Shared cached read of public content only. */
export async function getLessonFit({ lessonId }: { lessonId: string }): Promise<LessonFit | null> {
  "use cache";
  cacheLife("catalog");

  if (!isUuid(lessonId)) {
    return null;
  }

  cacheTag(getLibraryLessonCacheTag(lessonId));

  const lesson = await prisma.orm.public.Lesson.where({ id: lessonId, visibility: "public" })
    .select("id")
    .include("homeChapter", (homeChapter) =>
      homeChapter
        .select("homeCourseId", "id", "title")
        .include("lessons", (rows) => rows.orderBy((row) => row.position.asc()).select("lessonId")),
    )
    .first();

  const chapter = lesson?.homeChapter;

  if (!chapter) {
    return null;
  }

  cacheTag(getLibraryChapterCacheTag(chapter.id));

  return {
    chapter: {
      id: chapter.id,
      lessonCount: chapter.lessons.length,
      lessonNumber: chapter.lessons.findIndex((item) => item.lessonId === lessonId) + 1,
      title: chapter.title,
    },
    course: await findHomeCourse({ chapterId: chapter.id, courseId: chapter.homeCourseId }),
  };
}
