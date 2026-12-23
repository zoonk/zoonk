import "server-only";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { getOwnedGoal } from "../../learner/get-owned-goal";
import { getScopeSkillIds } from "./mistake-scope";

/**
 * What a run on this goal may ask and fix, or null when the goal isn't the learner's. A company's site always
 * names one: "every goal" reaches beyond it.
 */
export async function resolvePracticeScope({
  goalId,
  learner,
}: {
  goalId: string | undefined;
  learner: LearnerScope;
}) {
  if (!goalId) {
    return learner.organizationId ? null : { goal: null, skillIds: null };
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
