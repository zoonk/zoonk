import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { expectedInputs } from "../_utils/practice-controls";

/** The value to reach on the chart, when moving the controls there is the whole answer. */
export function getGoal(
  content: ActivityContentFor<"formulaModel">,
  charted: { id: string },
): number | null {
  const { check } = content;

  return check.kind === "numeric" &&
    expectedInputs(content) &&
    (check.output ?? charted.id) === charted.id
    ? check.answer
    : null;
}
