import "server-only";
import { readLevelTestSummary } from "../../language/level-test/read-level-test-summary";
import { findOwnedGoal, getAnswerTimeZone } from "../_utils/owned-goal";
import { nextLevelTestOut } from "./_utils/level-topics";

/** The language level a test-out could skip next: the one the learner left open, else the first eligible. */
export async function getNextLevelTestOut(goalId: string) {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready" || owned.goal.kind !== "language") {
    return null;
  }

  const { goal, userId } = owned;

  return nextLevelTestOut({
    goalId,
    levels: readLevelTestSummary(goal).eligibleTestOutLevels,
    timeZone: getAnswerTimeZone({ goal }),
    userId,
  });
}
