import "server-only";
import { getOwnedGoal } from "../../learner/get-owned-goal";
import { getScopeSkillIds } from "./mistake-scope";

/** What a run on this goal may ask and fix, or null when the goal isn't the learner's. */
export async function resolvePracticeScope({ goalId }: { goalId: string | undefined }) {
  if (!goalId) {
    return { goal: null, skillIds: null };
  }

  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return null;
  }

  return {
    goal: owned.goal,
    skillIds: await getScopeSkillIds({ goalId, userId: owned.goal.userId }),
  };
}
