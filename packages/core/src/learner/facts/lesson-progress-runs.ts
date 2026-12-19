import "server-only";
import { cacheTag } from "next/cache";
import { getUserProgressCacheTag } from "../../cache/tags";
import { findProgressVersion } from "../../lesson-player/_utils/lesson-rows";
import {
  findLastLessonFinish,
  loadProgressAnswers,
  loadVisitRuns,
} from "../../lesson-player/_utils/lesson-runs";
import { loadLessonTakes } from "../../lesson-player/_utils/lesson-takes";
import { practiceAnswers } from "../../lesson-player/_utils/practice-answers";
import { readPlaces } from "../../lesson-player/_utils/saved-place";
import { readUncheckedStepIds } from "../../lesson-player/_utils/unchecked-answers";
import { getRequestInstant } from "./request-instant";

export async function readLastLessonFinish(userId: string, lessonId: string) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId));

  return findLastLessonFinish({ lessonId, userId });
}

async function readLessonProgressRuns(userId: string, lessonId: string) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId));

  const [finishedAt, until] = await Promise.all([
    readLastLessonFinish(userId, lessonId),
    getRequestInstant(),
  ]);

  return loadVisitRuns({ finishedAt, lessonId, until, userId });
}

export async function readLessonProgressVersion(userId: string, lessonId: string) {
  "use cache: private";
  cacheTag(getUserProgressCacheTag(userId));
  const { runs } = await readLessonProgressRuns(userId, lessonId);
  return findProgressVersion({ lessonId, runs, userId });
}

/** What the learner answered in the lesson's unfinished sittings. */
export async function readLessonProgressAnswers(userId: string, lessonId: string) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId));

  const { guestRuns, runs } = await readLessonProgressRuns(userId, lessonId);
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

  const version = await readLessonProgressVersion(userId, lessonId);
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
