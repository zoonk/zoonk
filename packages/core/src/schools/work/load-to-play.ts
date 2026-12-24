import "server-only";
import { readLessonStage } from "../../library/lessons/read-lesson-stage";
import { loadPlayedVersion } from "./given-lesson";

/** Everything a given lesson is played from, read before the school's transaction opens. */
export async function loadToPlay({ lessonId, version }: { lessonId: string; version: number }) {
  const [played, stage] = await Promise.all([
    loadPlayedVersion({ lessonId, version }),
    readLessonStage(lessonId),
  ]);

  return played && { lesson: played.lesson, rows: played.given.steps, stage };
}
