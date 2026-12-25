import "server-only";
import { type LanguagePair } from "./_utils/level-test-bank";
import { loadLevelTestContext } from "./_utils/level-test-state";

export type LanguageLevelTestPreparation =
  | { learnerId: string; pair: LanguagePair; status: "preparing" | "ready"; upgrade?: true }
  | { status: "notFound" | "notLanguage" | "unauthorized" };

export async function prepareLanguageLevelTest(
  goalId: string,
): Promise<LanguageLevelTestPreparation> {
  const context = await loadLevelTestContext(goalId, { latest: true });

  if (context.status !== "ready") {
    return context;
  }

  const { bank, owned, progress } = context;
  const { goal, userId } = owned;
  const pair = { language: goal.language, targetLanguage: goal.targetLanguage };

  return {
    learnerId: userId,
    pair,
    status: bank ? "ready" : "preparing",
    ...(progress.attemptId && !progress.result && { upgrade: true as const }),
  };
}
