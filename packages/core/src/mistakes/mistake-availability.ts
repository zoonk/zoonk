import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { getLearnerTimeZone, getStudyTimeZone } from "../learner/_utils/goal-time-zone";
import { readPracticeMistakes } from "../learner/facts/practice-mistakes";
import { openVisibleMistakeWhere } from "./_utils/visible-mistake";
import { type MistakeAvailability } from "./contract";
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
    return skillId ? mistakes.filter((mistake) => mistake.skillId === skillId) : mistakes;
  }

  const mistakes = await prisma.mistake.findMany({
    select: {
      attemptId: true,
      createdAt: true,
      id: true,
      itemId: true,
      missedAt: true,
      skillId: true,
      snapshot: true,
      stepId: true,
      userId: true,
    },
    where: { ...openVisibleMistakeWhere, skillId, userId },
  });

  return filterMistakesWithPracticeMaterial({ mistakes });
}

/** Caller must authorize the learner and scoped goal first. */
export async function loadMistakePracticeAvailability(scope: {
  goalId?: string;
  skillId?: string;
  userId: string;
}): Promise<{ availability: MistakeAvailability; readyIds: ReadonlySet<string> }> {
  const eligible = await loadPracticeEligibleMistakes(scope);
  const readyIds = new Set(eligible.map((mistake) => mistake.id));
  return { availability: { ready: readyIds.size }, readyIds };
}

export async function countReadyMistakes({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<number> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  const candidate = await prisma.mistake.findFirst({
    select: { id: true },
    where: { ...openVisibleMistakeWhere, userId },
  });

  if (!candidate) {
    return 0;
  }

  const mistakes = await readPracticeMistakes(userId, goalId);
  return mistakes.length;
}
