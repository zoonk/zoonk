import "server-only";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "@zoonk/core/cache/tags";
import { getGoalPlacement } from "@zoonk/core/learner/placement/get-goal-placement";
import { getSession } from "@zoonk/core/users/get-session";
import { type PlacementOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { toPlacementOutcome } from "@zoonk/learner-web/onboarding/placement-outcome";
import { cacheTag } from "next/cache";

export async function readInitialPlacement(goalId: string): Promise<PlacementOutcome | null> {
  "use cache: private";

  const session = await getSession();

  if (session) {
    cacheTag(getGoalsCacheTag(session.user.id), getLearnerModelCacheTag(session.user.id));
  }

  const result = await getGoalPlacement({ goalId });
  return result.status === "ready" ? toPlacementOutcome(result.placement) : null;
}
