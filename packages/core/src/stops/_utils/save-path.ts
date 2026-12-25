import "server-only";
import { hasSavedPath } from "../../plans/path/compute-path";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { type PathFacts, loadPathFacts } from "./path-facts";

/**
 * Reads the goal's path for a learner's write on one of its stops, saving first the path a plan
 * from an earlier release is read through.
 */
export async function loadSavedFacts(
  input: Pick<Parameters<typeof loadPathFacts>[0], "goal" | "now" | "readBlueprint" | "timeZone">,
): Promise<PathFacts | null> {
  const facts = await loadPathFacts(input);

  if (!facts || hasSavedPath(facts.inputsKey)) {
    return facts;
  }

  await refreshGoalPath({ goalId: input.goal.id });
  return loadPathFacts(input);
}
