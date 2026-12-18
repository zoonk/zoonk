import "server-only";
import { withOnboardingMissions } from "../onboarding-missions/with-onboarding-missions";
import { findOwnedPlan } from "./_utils/owned-plan";
import { revalidatePlanTags } from "./_utils/replan";
import { type AppliedEdit, type PathEditInput, applyPathEdit } from "./path/edit-path";
import { withPlanRetry } from "./plan-conflict";

/** An applied or unchanged edit comes back with the onboarding missions it may have finished. */
export function changeGoalPath({ goalId, input }: PathEditInput) {
  return withOnboardingMissions({
    done: ["applied", "unchanged"],
    goalId,
    write: () => editOwnedPath({ goalId, input }),
  });
}

function editOwnedPath({
  goalId,
  input,
}: PathEditInput): Promise<AppliedEdit | { status: "unauthorized" }> {
  return withPlanRetry(async () => {
    const owned = await findOwnedPlan({ goalId, timeZone: input.timeZone });

    if (owned.status !== "ready") {
      return owned;
    }

    const result = await applyPathEdit({ context: owned.context, operations: input.operations });

    // The screen asked from a read the plan no longer matches, such as one another app's write left cached.
    if (result.status === "invalid") {
      revalidatePlanTags(owned.context.goal.userId);
    }

    return result;
  });
}
