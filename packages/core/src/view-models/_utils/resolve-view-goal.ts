import "server-only";
import { type Goal } from "@zoonk/db";
import { cacheTag } from "next/cache";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getLearningProfileCacheTag,
  getUserProgressCacheTag,
  getUserSubscriptionCacheTag,
} from "../../cache/tags";
import { readCurrentGoal } from "../../learner/facts/learning-profile";
import { getOwnedGoal } from "../../learner/get-owned-goal";
import { getLearnerSession } from "../../users/get-session";

export function tagViewGoalReads(userId: string) {
  cacheTag(
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getLearningProfileCacheTag(userId),
    getUserProgressCacheTag(userId),
    getUserSubscriptionCacheTag(userId),
  );
}

export type ViewGoalResult =
  | { goal: Goal; status: "ready" }
  | { status: "noGoal" | "notFound" | "unauthorized" };

/** Call inside use cache: private; resolves an owned goal or active default and tags its dependent reads. */
export async function resolveViewGoal(goalId?: string): Promise<ViewGoalResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  tagViewGoalReads(userId);

  if (goalId === undefined) {
    return readCurrentGoal(session);
  }

  if (!goalId) {
    return { status: "noGoal" };
  }

  const owned = await getOwnedGoal(goalId);

  return owned.status === "ready" ? { goal: owned.goal, status: "ready" } : owned;
}
