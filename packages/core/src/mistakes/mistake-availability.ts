import "server-only";
import { type Goal, db } from "@zoonk/db";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { getLearnerTimeZone, getStudyTimeZone } from "../learner/_utils/goal-time-zone";
import { readPracticeMistakes } from "../learner/facts/practice-mistakes";
import { getTopicId, scopedMistakes } from "./_utils/mistake-scope";
import { openVisibleMistakeWhere } from "./_utils/visible-mistake";
import {
  type PracticeMistake,
  filterMistakesWithPracticeMaterial,
} from "./mistake-practice-eligibility";

type LocalDay = { localDate: Date; timeZone: string };

export async function getPracticeTimeZone({
  goal,
  timeZone,
  userId,
}: {
  goal: Pick<Goal, "id" | "timezone" | "userId"> | null;
  timeZone?: string | null;
  userId: string;
}): Promise<string> {
  return goal ? getStudyTimeZone({ goal, timeZone }) : getLearnerTimeZone({ timeZone, userId });
}

/** Older misses remain eligible for a later-day correction. */
export function listReadyMistakes<TMistake extends Pick<PracticeMistake, "missedAt">>({
  localDate,
  mistakes,
  timeZone,
}: LocalDay & { mistakes: readonly TMistake[] }): TMistake[] {
  const before = getStartOfLocalDay({ localDate, timeZone }).getTime();
  return mistakes.filter((mistake) => mistake.missedAt.getTime() < before);
}

/** Caller must authorize the learner and scoped goal first; a skill counts only within the goal's, as practice does. */
async function loadPracticeEligibleMistakes({
  goalId,
  skillId,
  userId,
}: {
  goalId?: string;
  skillId?: string;
  userId: string;
}): Promise<PracticeMistake[]> {
  if (goalId) {
    const mistakes = await readPracticeMistakes(userId, goalId);
    return skillId ? mistakes.filter((mistake) => getTopicId(mistake) === skillId) : mistakes;
  }

  const mistakes = await db.query.mistakes.findMany({
    columns: {
      attemptId: true,
      conversationId: true,
      createdAt: true,
      id: true,
      itemId: true,
      missedAt: true,
      skillId: true,
      snapshot: true,
      stepId: true,
      userId: true,
    },
    where: {
      ...openVisibleMistakeWhere,
      ...scopedMistakes({ goal: null, learner: { userId }, skillIds: null, topicId: skillId }),
    },
  });

  return filterMistakesWithPracticeMaterial({ mistakes });
}

/** Caller must authorize the learner and scoped goal first. */
export async function loadMistakePracticeAvailability(scope: {
  goalId?: string;
  skillId?: string;
  userId: string;
}): Promise<ReadonlySet<string>> {
  const eligible = await loadPracticeEligibleMistakes(scope);
  return new Set(eligible.map((mistake) => mistake.id));
}

export async function hasReadyMistakes({
  goalId,
  userId,
}: {
  goalId?: string;
  userId: string;
}): Promise<boolean> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  const candidate = await db.query.mistakes.findFirst({
    columns: { id: true },
    where: { ...openVisibleMistakeWhere, userId },
  });

  if (!candidate) {
    return false;
  }

  const mistakes = await loadPracticeEligibleMistakes({ goalId, userId });
  return mistakes.length > 0;
}

export async function countChapterMistakes({
  goalId,
  skillIds,
  userId,
}: {
  goalId: string;
  skillIds: readonly string[];
  userId: string;
}) {
  const mistakes = await readPracticeMistakes(userId, goalId);
  return mistakes.filter((mistake) => mistake.skillId && skillIds.includes(mistake.skillId)).length;
}
