import "server-only";
import { hasSavedPath } from "../../plans/path/compute-path";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { type PathFacts } from "./path-facts";

/**
 * Saves the path a plan from an earlier release is read through, before a learner's write on one of
 * its stops. True when it was saved now, so what was read before it must be read again.
 */
export async function savePathFor({
  facts,
  goalId,
}: {
  facts: Pick<PathFacts, "inputsKey">;
  goalId: string;
}): Promise<boolean> {
  if (hasSavedPath(facts.inputsKey)) {
    return false;
  }

  await refreshGoalPath({ goalId });
  return true;
}
