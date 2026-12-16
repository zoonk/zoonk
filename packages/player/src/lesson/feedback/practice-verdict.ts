"use client";

import { getStepSampleAnswer } from "@zoonk/core/lesson-player/grade-step-answer";
import { hasWordBank } from "../_utils/lesson-steps";
import { type ShownVerdict, useShownVerdict } from "./lesson-verdict";

/** With no answer the notebook can't tell whether this device asked for speech or a translation. */
export function usePracticeVerdict(): ShownVerdict | null {
  const shown = useShownVerdict();

  if (!shown || shown.answer || shown.result.heard) {
    return shown;
  }

  const { result, step } = shown;

  if (step.kind !== "spokenAnswer" && !hasWordBank(step)) {
    return shown;
  }

  const correctAnswer = getStepSampleAnswer(step) ?? result.correctAnswer;

  return correctAnswer
    ? { ...shown, result: { ...result, answerText: null, checked: false, correctAnswer } }
    : shown;
}
