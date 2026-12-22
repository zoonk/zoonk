import "server-only";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../../cache/tags";
import { loadNotebookSkillIds } from "../../mistakes/notebook-skills";
import { readGoalPlan } from "../_utils/read-goal-plan";
import { readAdmittedGoal } from "./owned-goal";

/** GET-only fact after ownership authorization; writes call `loadNotebookSkillIds` for fresh reads. */
export async function readNotebookSkillIds(userId: string, goalId: string): Promise<string[]> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  const goal = await readAdmittedGoal(userId, goalId);

  return goal ? loadNotebookSkillIds({ goal, readPlan: readGoalPlan, sharedLibrary: true }) : [];
}
