import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { isTimeZoneUnchanged, moveGoalTimeZoneInTransaction } from "./_utils/move-goal-time-zone";
import { findOwnedGoal } from "./_utils/owned-goal";

const MAX_FOLLOW_ATTEMPTS = 2;

export type FollowGoalTimeZoneResult =
  | { moved: boolean; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** Reload the screen when moved is true; a lost race is retried once from fresh goal state. */
export async function followGoalTimeZone({
  attempt = 1,
  goalId,
  timeZone,
}: {
  attempt?: number;
  goalId: string;
  timeZone: string;
}): Promise<FollowGoalTimeZoneResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;

  if (timeZone === goal.timezone) {
    return { moved: false, status: "ready" };
  }

  const { data: move, error } = await safeAsync(() =>
    prisma.$transaction((tx) =>
      moveGoalTimeZoneInTransaction(tx, {
        fromZone: goal.timezone,
        goalId: goal.id,
        toZone: timeZone,
        userId,
      }),
    ),
  );

  if (error) {
    if (!isTimeZoneUnchanged(error)) {
      throw error;
    }

    if (error.reason !== "studied" && attempt < MAX_FOLLOW_ATTEMPTS) {
      return followGoalTimeZone({ attempt: attempt + 1, goalId: goal.id, timeZone });
    }

    return { moved: false, status: "ready" };
  }

  if (move.kind !== "moved") {
    return { moved: false, status: "ready" };
  }

  revalidateCacheTags([getGoalsCacheTag(userId), getLearnerModelCacheTag(userId)]);
  return { moved: true, status: "ready" };
}
