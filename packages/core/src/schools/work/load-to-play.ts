import "server-only";
import { readLessonStage } from "../../library/lessons/read-lesson-stage";
import { loadGivenLesson, loadGivenScreens } from "./given-lesson";

/** Everything a given lesson is played from, read before the school's transaction opens. */
export async function loadToPlay({ lessonId, version }: { lessonId: string; version: number }) {
  const [lesson, stage] = await Promise.all([
    loadGivenLesson({ lessonId, version }),
    readLessonStage(lessonId),
  ]);

  const screens = lesson && (await loadGivenScreens({ lesson, version }));
  return lesson && screens ? { lesson, screens, stage } : null;
}
