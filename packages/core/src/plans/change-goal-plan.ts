import "server-only";
import { findOwnedPlan } from "./_utils/owned-plan";
import { revalidatePlanTags } from "./_utils/replan";
import { type AppliedEdit, type PathEditInput, applyPathEdit } from "./path/edit-path";
import { type OnPathLessonStates } from "./path/open-lesson-states";
import { withPlanRetry } from "./plan-conflict";

export async function changeGoalPath({
  goalId,
  input,
  onLessonStates,
}: PathEditInput & { onLessonStates?: OnPathLessonStates }): Promise<
  AppliedEdit | { status: "unauthorized" }
> {
  return withPlanRetry(async () => {
    const owned = await findOwnedPlan({ goalId, timeZone: input.timeZone });

    if (owned.status !== "ready") {
      return owned;
    }

    const result = await applyPathEdit({
      context: owned.context,
      onLessonStates,
      operations: input.operations,
    });

    // The screen asked from a read the plan no longer matches, such as one another app's write left cached.
    if (result.status === "invalid") {
      revalidatePlanTags(owned.context.goal.userId);
    }

    return result;
  });
}
