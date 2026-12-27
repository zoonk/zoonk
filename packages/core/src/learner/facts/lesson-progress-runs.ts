import { db, jsonAt } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getString } from "@zoonk/utils/json";
import { cacheTag } from "next/cache";
import "server-only";
import { getLibraryLessonCacheTag, getUserProgressCacheTag } from "../../cache/tags";
import { findSittingVersion } from "../../lesson-player/_utils/lesson-rows";
import {
  NOT_A_CAPSULE,
  findCountedGoals,
  findLastLessonFinish,
  lessonRunsWhere,
  loadProgressAnswers,
  loadVisitRuns,
} from "../../lesson-player/_utils/lesson-runs";
import { loadLessonTakes } from "../../lesson-player/_utils/lesson-takes";
import { practiceAnswers } from "../../lesson-player/_utils/practice-answers";
import { readPlaces } from "../../lesson-player/_utils/saved-place";
import {
  readDeferredStepIds,
  readUncheckedStepIds,
} from "../../lesson-player/_utils/unchecked-answers";
import { getRequestInstant } from "./request-instant";

/** A device keeps an unsent answer for a week, and the guest may have started its lessons well before. */
const LINKED_GUEST_WINDOW_MS = 30 * MS_PER_DAY;

export async function readLastLessonFinish(
  userId: string,
  lessonId: string,
  organizationId?: string,
) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId));

  return findLastLessonFinish({ lessonId, organizationId, userId });
}

/** The guests whose progress moved to this learner lately: their unsent answers on a device are the learner's. */
export async function readLinkedGuestIds(userId: string) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId));

  const until = await getRequestInstant();

  const runs = await db.query.learningEvents.findMany({
    columns: { contentIds: true },
    where: {
      RAW: (row) => jsonAt(row.contentIds, ["guestId"]).isNotNull(),
      startedAt: { gte: new Date(until.getTime() - LINKED_GUEST_WINDOW_MS) },
      userId,
    },
  });

  return [...new Set(runs.flatMap(({ contentIds }) => getString(contentIds, "guestId") ?? []))];
}

async function readLessonProgressRuns(userId: string, lessonId: string, organizationId?: string) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId), getLibraryLessonCacheTag(lessonId));

  const [finishedAt, until] = await Promise.all([
    readLastLessonFinish(userId, lessonId, organizationId),
    getRequestInstant(),
  ]);

  const { guestRuns, runs } = await loadVisitRuns({
    finishedAt,
    lessonId,
    organizationId,
    until,
    userId,
  });

  return { completions: practiceAnswers(runs), guestRuns, places: readPlaces(runs), runs };
}

export async function readOpenedLessonGoal(
  userId: string,
  lessonId: string,
  organizationId?: string,
) {
  const { runs } = await readLessonProgressRuns(userId, lessonId, organizationId);
  return runs.at(-1)?.goalId;
}

/** The lesson version the learner's unfinished sittings play; null plays the current one. */
export async function readOpenedLessonVersion(
  userId: string,
  lessonId: string,
  organizationId?: string,
) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId), getLibraryLessonCacheTag(lessonId));

  const { completions, places, runs } = await readLessonProgressRuns(
    userId,
    lessonId,
    organizationId,
  );

  const [first] = runs;

  return first
    ? findSittingVersion({ completions, lessonId, places, since: first.startedAt, userId })
    : null;
}

/** What the learner answered in the lesson's unfinished sittings, on the version they play. */
export async function readLessonProgressAnswers(
  userId: string,
  lessonId: string,
  organizationId?: string,
) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId), getLibraryLessonCacheTag(lessonId));

  const [{ completions, guestRuns, places, runs }, version] = await Promise.all([
    readLessonProgressRuns(userId, lessonId, organizationId),
    readOpenedLessonVersion(userId, lessonId, organizationId),
  ]);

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
    completions,
    guestRuns,
    places,
    takes: takes.filter((take) => !countedIds.has(take.id)),
    uncheckedStepIds: readUncheckedStepIds(runs),
  };
}

export async function readDeferredPractice(
  userId: string,
  lessonId: string,
  organizationId?: string,
) {
  "use cache: private";
  cacheTag(getUserProgressCacheTag(userId));
  const goalIds = await findCountedGoals(db, { organizationId, userId });

  const last = await db.query.learningEvents.findFirst({
    columns: { contentIds: true, id: true },
    orderBy: { endedAt: "desc" },
    where: {
      ...lessonRunsWhere({ goalIds, lessonId, userId }),
      ...NOT_A_CAPSULE,
      endedAt: { isNotNull: true },
    },
  });

  if (!last) {
    return;
  }

  const answered = practiceAnswers([last]);

  const stepId = readDeferredStepIds([last]).find(
    (id) => !answered.some((item) => item.stepId === id),
  );

  return stepId ? { runId: last.id, stepId } : undefined;
}
