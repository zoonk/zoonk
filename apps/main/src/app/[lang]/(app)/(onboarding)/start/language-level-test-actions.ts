"use server";

import { postAsLearner } from "@/lib/api/learner-api";
import { answerLanguageLevelTest } from "@zoonk/core/language/level-test/answer-language-level-test";
import { finishLanguageLevelTest } from "@zoonk/core/language/level-test/finish-language-level-test";
import { gradeLevelTestSpeech } from "@zoonk/core/language/level-test/grade-level-test-speech";
import {
  type LanguageLevelTestView,
  levelTestAnswerInputSchema,
} from "@zoonk/core/language/level-test/level-test-contract";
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
    return null;
  }

  const result = await answerLanguageLevelTest({ goalId, input: parsed.data });
  return result.status === "ready" ? result.test : null;
}

export async function speakLevelTestAction(
  goalId: string,
  form: FormData,
): Promise<LanguageLevelTestView | "noSpeech" | "signUpRequired" | null> {
  const audio = form.get("audio");

  if (!(audio instanceof Blob)) {
    return null;
  }

  const result = await gradeLevelTestSpeech({
    audio: { bytes: new Uint8Array(await audio.arrayBuffer()), mediaType: audio.type },
    goalId,
  });

  if (result.status === "noSpeech" || result.status === "signUpRequired") {
    return result.status;
  }

  return result.status === "ready" ? result.test : null;
}

export async function finishLevelTestAction(goalId: string): Promise<boolean> {
  const result = await finishLanguageLevelTest(goalId);
  return result.status === "ready";
}
