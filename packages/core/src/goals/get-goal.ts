import "server-only";
import { cacheTag } from "next/cache";
import {
  getGoalsCacheTag,
  getLearningProfileCacheTag,
  getUserSubscriptionCacheTag,
} from "../cache/tags";
import { readActiveGoal, readLearningProfile } from "../learner/facts/learning-profile";
import { readReadingScripts } from "../learner/facts/reading-scripts";
import { readRecentCountries } from "../learner/facts/recent-countries";
import { readActiveSubscription } from "../learner/facts/subscription";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { readGoalPathView } from "./_utils/goal-path-view";
import { loadGoalViews } from "./_utils/goal-view";
import { type GoalPathView, type GoalView } from "./goal-contract";

export type GoalResult =
  | { goal: GoalView; status: "ready" }
  | { status: "notFound" | "unauthorized" };

export async function getGoal(goalId: string): Promise<GoalResult> {
  "use cache: private";

  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  cacheTag(
    getGoalsCacheTag(owned.userId),
    getLearningProfileCacheTag(owned.userId),
    getUserSubscriptionCacheTag(owned.userId),
  );

  const profile = await readLearningProfile(owned.userId);
  const fallbackGoal = profile?.activeGoalId ? null : await readActiveGoal(owned.userId);
  const activeGoalId = profile?.activeGoalId ?? fallbackGoal?.id ?? null;

  const [goal] = await loadGoalViews({
    activeGoalId,
    goals: [owned.goal],
    readRecentCountries,
    readScripts: readReadingScripts,
    readSubscription: readActiveSubscription,
  });

  return goal ? { goal, status: "ready" } : { status: "notFound" };
}

export async function getPathGoal(
  goalId: string,
): Promise<{ goal: GoalPathView; status: "ready" } | { status: "notFound" | "unauthorized" }> {
  "use cache: private";

  const result = await getGoal(goalId);

  return result.status === "ready"
    ? { goal: await readGoalPathView(result.goal), status: "ready" }
    : result;
}
