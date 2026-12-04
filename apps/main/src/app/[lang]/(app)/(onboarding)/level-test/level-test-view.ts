import "server-only";
import { getLanguageLevelTest } from "@zoonk/core/language/level-test/get-language-level-test";
import { type LanguageLevelTestView } from "@zoonk/core/language/level-test/level-test-contract";
import { readLevelTestAttempts } from "@zoonk/core/language/level-test/read-level-test-summary";
import { getOwnedGoal } from "@zoonk/core/learner/get-owned-goal";
import { isUuid } from "@zoonk/utils/uuid";

/** The goal's level test as it stands: its open attempt, or the offer of a new one. */
export async function readLevelTestView(goalId: string): Promise<LanguageLevelTestView | null> {
  if (!isUuid(goalId)) {
    return null;
  }

  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return null;
  }

  const attemptId = readLevelTestAttempts(owned.goal).attempt?.attemptId;
  const result = await getLanguageLevelTest(goalId, attemptId);
  return result.status === "ready" ? result.test : null;
}
