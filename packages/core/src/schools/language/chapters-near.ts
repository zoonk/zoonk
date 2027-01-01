import "server-only";
import {
  loadLanguagePath,
  readSchoolLanguageLesson,
} from "../../library/courses/load-language-path";
import { MOST_AHEAD } from "../student/plan-subject";

/** The chapter a lesson of a language is in and those after it that a student's page shows with it. */
export async function listChaptersNear(lessonId: string): Promise<string[]> {
  const course = await readSchoolLanguageLesson(lessonId);
  const path = course && (await loadLanguagePath(course.courseId));
  const lessons = path?.lessons ?? [];
  const on = lessons.find(({ id }) => id === lessonId);

  if (!on) {
    return [];
  }

  const chapterIds = [...new Set(lessons.map(({ chapterId }) => chapterId))];
  const at = chapterIds.indexOf(on.chapterId);

  return chapterIds.slice(at, at + 1 + MOST_AHEAD);
}
