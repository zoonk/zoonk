import "server-only";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../../cache/tags";
import {
  type TimedPracticeMistake,
  loadPracticeMistakes,
} from "../../mistakes/mistake-practice-eligibility";
import { readNotebookSkillIds } from "./notebook-skills";
import { readAdmittedGoal } from "./owned-goal";

/** GET-only fact after ownership authorization; writes call `loadPracticeMistakes` for fresh reads. */
export async function readPracticeMistakes(
  userId: string,
  goalId: string,
): Promise<TimedPracticeMistake[]> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  const [goal, skillIds] = await Promise.all([
    readAdmittedGoal(userId, goalId),
    readNotebookSkillIds(userId, goalId),
  ]);

  if (!goal) {
    return [];
  }

  return loadPracticeMistakes({ skillIds, userId });
}
