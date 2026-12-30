import "server-only";
import { inSessionReadingScript } from "../language/reading-script/_utils/learner-script";
import { getStoredPublicLessons } from "../library/lessons/get-public-library-lesson";
import { getCatalogCourse } from "./_utils/catalog-course";

/**
 * A lesson's public page as `courseId` places it: null unless that course is published (or the
 * viewer's own) and its outline holds the lesson, as main's lesson pages resolve through their course.
 */
export async function getCatalogLesson({
  courseId,
  lessonId,
}: {
  courseId: string;
  lessonId: string;
}) {
  const catalog = await getCatalogCourse(courseId);

  if (!catalog) {
    return null;
  }

  const placed = catalog.placements.some((placement) =>
    placement.chapter.lessons.some((lesson) => lesson.id === lessonId),
  );

  if (!placed) {
    return null;
  }

  const lessons = await getStoredPublicLessons([lessonId]);
  return inSessionReadingScript(lessons.get(lessonId) ?? null, catalog.course.targetLanguage);
}
