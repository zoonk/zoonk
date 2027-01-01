import "server-only";
import {
  loadLanguagePath,
  readSchoolLanguageLesson,
} from "../../library/courses/load-language-path";
import { readLessonStage } from "../../library/lessons/read-lesson-stage";
import { loadPlayedVersion } from "./given-lesson";

/** Everything a given lesson is played from, read before the school's transaction opens. */
export async function loadToPlay({ lessonId, version }: { lessonId: string; version: number }) {
  const [played, stage] = await Promise.all([
    loadPlayedVersion({ lessonId, version }),
    readLessonStage(lessonId),
  ]);

  if (!played) {
    return null;
  }

  const { lesson } = played;

  const course = lesson.targetLanguage ? await readSchoolLanguageLesson(lessonId) : null;
  const path = course ? await loadLanguagePath(course.courseId) : null;

  return {
    lesson,
    path: path?.lessons.some((one) => one.id === lesson.id) ? path : null,
    rows: played.given.steps,
    stage,
  };
}
