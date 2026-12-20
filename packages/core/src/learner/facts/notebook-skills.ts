import "server-only";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../../cache/tags";
import { loadNotebookSkillIds } from "../../mistakes/notebook-skills";
import { readGoalPlan } from "../_utils/read-goal-plan";

/** GET-only fact after ownership authorization; writes call `loadNotebookSkillIds` for fresh reads. */
export async function readNotebookSkillIds(userId: string, goalId: string): Promise<string[]> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  return loadNotebookSkillIds({ goalId, readPlan: readGoalPlan, sharedLibrary: true, userId });
}
