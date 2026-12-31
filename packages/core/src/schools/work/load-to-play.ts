import "server-only";
import {
  languageCourseId,
  loadLanguagePath,
  readAdultLanguages,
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

  const path =
    (stage === "youngTeens" || stage === null) && lesson.targetLanguage
      ? await loadLanguagePath(
          languageCourseId(
            lesson.language,
            lesson.targetLanguage,
            stage === null
              ? await readAdultLanguages({ targetLanguage: lesson.targetLanguage })
              : null,
          ),
        )
      : null;

  return {
    lesson,
    path: path?.lessons.some((one) => one.id === lesson.id) ? path : null,
    rows: played.given.steps,
    stage,
  };
}
