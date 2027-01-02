import { type LessonStepCheckResult } from "@zoonk/core/lesson-player/contract";
import {
  type LessonPlayerAdapters,
  type PlayableLibraryStep,
} from "@zoonk/player/lesson/lesson-player-types";

const OPEN: LessonStepCheckResult = {
  checked: false,
  correctAnswer: null,
  corrections: [],
  expected: null,
  feedback: null,
  isCorrect: false,
  keyPoints: null,
  savedMistake: false,
  score: null,
  spelling: null,
};

/**
 * Whatever a school has nobody to listen to stays on the device: whoever said it hears it again beside the
 * recording of the line, or beside an example for a talk to somebody, and only that they said it is kept.
 */
export function withOwnVoice({
  adapters,
  steps,
}: {
  adapters: LessonPlayerAdapters;
  steps: readonly PlayableLibraryStep[];
}): LessonPlayerAdapters {
  const talks = new Set(
    steps.flatMap((step) =>
      step.kind === "activity" && step.content.template === "speak" ? [step.id] : [],
    ),
  );

  const { checkStep } = adapters;

  return {
    gradeSpokenAnswer: async () => ({ status: "unheard" }),
    ...adapters,
    checkStep: async ({ practiceAction, recording, ...sent }) => {
      if (!talks.has(sent.stepId)) {
        return checkStep({ ...sent, practiceAction, recording });
      }

      if (practiceAction === "record") {
        return checkStep({ ...sent, answer: { kind: "said" }, retryRound: undefined });
      }

      const practiceStatus = practiceAction === "defer" ? "deferred" : "ready";
      return { result: { ...OPEN, practiceStatus }, status: "checked" };
    },
  };
}
