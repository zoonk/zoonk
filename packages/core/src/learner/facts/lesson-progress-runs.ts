import "server-only";
import { cacheTag } from "next/cache";
import { getUserProgressCacheTag } from "../../cache/tags";
import {
  findLastLessonFinish,
  loadProgressAnswers,
  loadProgressRuns,
} from "../../lesson-player/_utils/lesson-runs";
import { loadLessonTakes } from "../../lesson-player/_utils/lesson-takes";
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

  return loadProgressRuns({ finishedAt, lessonId, until, userId });
}

/** What the learner answered in the lesson's unfinished sittings. */
export async function readLessonProgressAnswers(userId: string, lessonId: string) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId));

  const [first] = await readLessonProgressRuns(userId, lessonId);

  if (!first) {
    return { attempts: [], takes: [] };
  }

  const progress = { lessonId, since: first.startedAt, userId };

  // A held take can become an attempt between reads. Read takes first and prefer the
  // recorded attempt if both reads found it.
  const takes = await loadLessonTakes(progress);
  const attempts = await loadProgressAnswers(progress);
  const countedIds = new Set(attempts.map((attempt) => attempt.id));

  return { attempts, takes: takes.filter((take) => !countedIds.has(take.id)) };
}
