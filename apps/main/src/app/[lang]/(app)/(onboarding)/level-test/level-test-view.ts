import "server-only";
import { getLanguageLevelTest } from "@zoonk/core/language/level-test/get-language-level-test";
import { type LanguageLevelTestView } from "@zoonk/core/language/level-test/level-test-contract";
import { isUuid } from "@zoonk/utils/uuid";

/** The goal's level test as it stands: its open attempt, or the offer of a new one. */
export async function readLevelTestView(goalId: string): Promise<LanguageLevelTestView | null> {
  if (!isUuid(goalId)) {
    return null;
  }

  const result = await getLanguageLevelTest(goalId);
  return result.status === "ready" ? result.test : null;
}
