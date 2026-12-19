import { cacheTag } from "next/cache";
import "server-only";
import { getLibraryLessonCacheTag, getUserProgressCacheTag } from "../../cache/tags";
import {
  findLastLessonFinish,
  loadProgressAnswers,
  loadVisitRuns,
} from "../../lesson-player/_utils/lesson-runs";
import { loadLessonTakes } from "../../lesson-player/_utils/lesson-takes";
import { practiceAnswers } from "../../lesson-player/_utils/practice-answers";
import { findProgressVersion } from "../../lesson-player/_utils/progress-version";
import { readPlaces } from "../../lesson-player/_utils/saved-place";
import { readUncheckedStepIds } from "../../lesson-player/_utils/unchecked-answers";
import { getRequestInstant } from "./request-instant";

export async function readLastLessonFinish(userId: string, lessonId: string) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId));

  return findLastLessonFinish({ lessonId, userId });
}

export async function readLessonProgressRuns(userId: string, lessonId: string) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId), getLibraryLessonCacheTag(lessonId));

  const [finishedAt, until] = await Promise.all([
    readLastLessonFinish(userId, lessonId),
    getRequestInstant(),
  ]);

  const visit = await loadVisitRuns({ finishedAt, lessonId, until, userId });
  const version = await findProgressVersion({ lessonId, runs: visit.runs, userId });
  return { ...visit, version };
}

/** What the learner answered in the lesson's unfinished sittings. */
export async function readLessonProgressAnswers(userId: string, lessonId: string) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId), getLibraryLessonCacheTag(lessonId));

  const { guestRuns, runs, version } = await readLessonProgressRuns(userId, lessonId);
  const [first] = runs;

  if (!first) {
    return {
      attempts: [],
      completions: [],
      guestRuns,
      places: [],
      takes: [],
      uncheckedStepIds: [],
    };
  }

  const progress = { lessonId, since: first.startedAt, userId, version };

  // A held take can become an attempt between reads. Read takes first and prefer the
  // recorded attempt if both reads found it.
  const takes = await loadLessonTakes(progress);
  const attempts = await loadProgressAnswers(progress);
  const countedIds = new Set(attempts.map((attempt) => attempt.id));

  return {
    attempts,
    completions: practiceAnswers(runs),
    guestRuns,
    places: readPlaces(runs),
    takes: takes.filter((take) => !countedIds.has(take.id)),
    uncheckedStepIds: readUncheckedStepIds(runs),
  };
}
