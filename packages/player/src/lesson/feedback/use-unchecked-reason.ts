"use client";

import { useExtracted } from "next-intl";
import { useLessonPlayerConfig } from "../lesson-player-context";
import { type LessonStepResult, type PlayableLibraryStep } from "../lesson-player-types";

/**
 * Why an answer wasn't checked: a question checked a few times today, or a screen a fix changed
 * after the learner started, which has no answer to show since they may still see the old screen.
 * A reply shows its right reply alone: the learner just goes on.
 */
export function useUncheckedReason({
  result,
  step,
}: {
  result: LessonStepResult;
  step: PlayableLibraryStep;
}) {
  const t = useExtracted();
  const { slots } = useLessonPlayerConfig();

  if (result.checked || result.answerText === null || result.waitsForTeacher) {
    return null;
  }

  if (step.kind === "reply" && result.correctAnswer) {
    return null;
  }

  if (slots.uncheckedReason) {
    return slots.uncheckedReason;
  }

  if (!result.correctAnswer) {
    return t({
      description:
        "Under “Not checked this time”: we corrected this lesson question while the learner was in the lesson, so their answer isn't graded either way.",
      message: "This question was updated after you started, so this answer doesn’t count.",
    });
  }

  return t({
    description:
      "Under “Not checked this time”, over a sample answer the learner can compare theirs with.",
    message: "This question was already checked a few times today, so this answer doesn’t count.",
  });
}
