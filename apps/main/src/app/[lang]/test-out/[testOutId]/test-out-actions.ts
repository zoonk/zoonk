"use server";

import { answerTestOut } from "@zoonk/core/learner/test-out/answer-test-out";
import { finishTestOut } from "@zoonk/core/learner/test-out/finish-test-out";
import { testOutAnswerInputSchema } from "@zoonk/core/learner/test-out/test-out-contract";
import { NOTHING_REACHED } from "@zoonk/core/sessions/reached";
import { type TestOutOutcome } from "@zoonk/learn/questions/test-out-run";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

type Sitting = { goalId: string; testOutId: string };

/** False when it wasn't saved; the same answer sent again is saved once. */
export async function answerTestOutAction(sitting: Sitting, input: unknown): Promise<boolean> {
  const parsed = testOutAnswerInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("answerTestOutAction", parsed.error);
    return false;
  }

  const result = await answerTestOut({ ...sitting, input: parsed.data });
  return result.status === "ready";
}

/** Null when it couldn't finish; finishing again returns the same result. */
export async function finishTestOutAction(sitting: Sitting): Promise<TestOutOutcome> {
  const result = await finishTestOut(sitting);
  const finished = result.status === "ready" ? result.testOut : null;

  if (!finished?.result) {
    return null;
  }

  const { celebration, result: outcome } = finished;

  return {
    answered: outcome.answered,
    ceremony: celebration?.ceremony ?? null,
    certificates: celebration?.certificates ?? [],
    changeId: outcome.changeId,
    correct: outcome.correct,
    finishedChapter: celebration?.finishedChapter ?? null,
    onboardingMissions: result.status === "ready" ? result.onboardingMissions : null,
    passed: outcome.passed,
    reached: celebration?.reached ?? NOTHING_REACHED,
    skippedLessons: outcome.lessonsSkipped,
    total: outcome.total,
  };
}
