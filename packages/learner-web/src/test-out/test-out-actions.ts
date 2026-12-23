"use server";

import { answerTestOut } from "@zoonk/core/learner/test-out/answer-test-out";
import { finishTestOut } from "@zoonk/core/learner/test-out/finish-test-out";
import { testOutAnswerInputSchema } from "@zoonk/core/learner/test-out/test-out-contract";
import { NOTHING_REACHED } from "@zoonk/core/sessions/reached";
import { type TestOutOutcome } from "@zoonk/learn/questions/test-out-run";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { logRefusedInput } from "../lib/refused-input";

const sittingSchema = z.object({ goalId: uuidSchema(), testOutId: uuidSchema() });

type Sitting = z.infer<typeof sittingSchema>;

/** False when it wasn't saved; the same answer sent again is saved once. */
export async function answerTestOutAction(
  sitting: Unchecked<Sitting>,
  input: unknown,
): Promise<boolean> {
  const place = sittingSchema.safeParse(sitting);
  const parsed = testOutAnswerInputSchema.safeParse(input);

  if (!place.success || !parsed.success) {
    await logRefusedInput("answerTestOutAction", place.error ?? parsed.error);
    return false;
  }

  const result = await answerTestOut({ ...place.data, input: parsed.data });
  return result.status === "ready";
}

/** Null when it couldn't finish; finishing again returns the same result. */
export async function finishTestOutAction(sitting: Unchecked<Sitting>): Promise<TestOutOutcome> {
  const place = sittingSchema.safeParse(sitting);

  if (!place.success) {
    await logRefusedInput("finishTestOutAction", place.error);
    return null;
  }

  const result = await finishTestOut(place.data);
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
