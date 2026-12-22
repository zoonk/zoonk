"use server";

import { answerLanguageLevelTest } from "@zoonk/core/language/level-test/answer-language-level-test";
import {
  type LanguageLevelTestView,
  levelTestAnswerInputSchema,
} from "@zoonk/core/language/level-test/level-test-contract";
import { postAsLearner } from "@zoonk/learner-web/lib/api/learner-api";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { isUuid } from "@zoonk/utils/uuid";

/** Only from the learner's tap to begin or try again, never from showing the test. */
export async function startLevelTestBankAction(goalId: string): Promise<boolean> {
  if (!isUuid(goalId)) {
    return false;
  }

  const response = await postAsLearner({
    path: `/v1/goals/${encodeURIComponent(goalId)}/language-level-test/generations`,
  });

  return response.ok;
}

export async function answerLevelTestAction(
  goalId: string,
  input: unknown,
): Promise<LanguageLevelTestView | null> {
  const parsed = levelTestAnswerInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("answerLevelTestAction", parsed.error);
    return null;
  }

  const result = await answerLanguageLevelTest({ goalId, input: parsed.data });
  return result.status === "ready" ? result.test : null;
}
