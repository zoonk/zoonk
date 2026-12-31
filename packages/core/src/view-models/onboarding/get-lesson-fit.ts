import "server-only";
import { asc, db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import {
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getLibraryChapterCacheTag,
  getLibraryLessonCacheTag,
} from "../../cache/tags";
import { inSessionReadingScript } from "../../language/reading-script/_utils/learner-script";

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
    db.query.courses.findFirst({
      columns: { id: true, title: true },
      where: { id: courseId, isPublished: true, visibility: "public" },
    }),
    db.query.courseChapters.findFirst({
      orderBy: (row) => [asc(row.level), asc(row.position)],
      where: { courseId },
    }),
    db.$count(tables.courseChapters, matching.courseChapters({ chapterId, courseId })),
  ]);

  const startsAtChapter = placed > 0 && first?.chapterId !== chapterId;

  return course
    ? { id: course.id, startChapterId: startsAtChapter ? chapterId : null, title: course.title }
    : null;
}

async function getCachedLessonFit(
  lessonId: string,
): Promise<{ fit: LessonFit; targetLanguage: string | null } | null> {
  "use cache";
  cacheLife("catalog");

  if (!isUuid(lessonId)) {
    return null;
  }

  cacheTag(getLibraryLessonCacheTag(lessonId));

  const lesson = await db.query.lessons.findFirst({
    columns: { targetLanguage: true },
    where: { id: lessonId, visibility: "public" },
    with: {
      homeChapter: {
        columns: { homeCourseId: true, id: true, title: true },
        with: { lessons: { columns: { lessonId: true }, orderBy: { position: "asc" } } },
      },
    },
  });

  const chapter = lesson?.homeChapter;

  if (!chapter) {
    return null;
  }

  cacheTag(getLibraryChapterCacheTag(chapter.id));

  return {
    fit: {
      chapter: {
        id: chapter.id,
        lessonCount: chapter.lessons.length,
        lessonNumber: chapter.lessons.findIndex((item) => item.lessonId === lessonId) + 1,
        title: chapter.title,
      },
      course: await findHomeCourse({ chapterId: chapter.id, courseId: chapter.homeCourseId }),
    },
    targetLanguage: lesson.targetLanguage,
  };
}

/** Public content only, as whoever asks reads it. */
export async function getLessonFit({ lessonId }: { lessonId: string }): Promise<LessonFit | null> {
  const cached = await getCachedLessonFit(lessonId);
  return cached && inSessionReadingScript(cached.fit, cached.targetLanguage);
}
