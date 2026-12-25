import { type LessonStepCheckResult } from "@zoonk/core/lesson-player/contract";
import { gradeStepAnswer, needsPrivateCheck } from "@zoonk/core/lesson-player/grade-step-answer";
import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { isServerGradedAnswer } from "../lesson/_utils/lesson-steps";
import { type LessonCheckOutcome, type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { localAdapters } from "./preview-lesson";

type CheckInput = Parameters<LessonPlayerAdapters["checkStep"]>[0];

const NOT_CHECKED: LessonStepCheckResult = {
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

/** A practice said aloud: it's played back beside the lesson's example, and never leaves the device. */
function checkSpoken(action: NonNullable<CheckInput["practiceAction"]>): LessonStepCheckResult {
  switch (action) {
    case "defer":
      return { ...NOT_CHECKED, practiceStatus: "deferred" };
    case "prepare":
      return { ...NOT_CHECKED, practiceStatus: "ready" };
    case "record":
      return { ...NOT_CHECKED, readings: { kind: "speak", transcript: "" } };
    default:
      return action satisfies never;
  }
}

/**
 * Plays a real lesson without a run: nothing is saved and no model answers. `askServer` grades, by
 * code, the answers the player can't, since the browser never gets what's right on those screens.
 */
export function checkedAdapters({
  askServer,
  lesson,
}: {
  askServer: (input: Pick<CheckInput, "answer" | "stepId">) => Promise<LessonCheckOutcome>;
  lesson: PlayableLibraryLesson;
}): LessonPlayerAdapters {
  const local = localAdapters(lesson);

  return {
    ...local,
    checkStep: async (input) => {
      const { answer, practiceAction, stepId } = input;
      const step = lesson.steps.find((item) => item.id === stepId);

      if (practiceAction) {
        return { result: checkSpoken(practiceAction), status: "checked" };
      }

      const graded = step && gradeStepAnswer({ answer, language: lesson.language, step });

      if (
        step &&
        (needsPrivateCheck(step, answer) ||
          isServerGradedAnswer({ answer, isCorrect: graded?.isCorrect, step }))
      ) {
        return askServer({ answer, stepId });
      }

      const checked = await local.checkStep(input);

      // Nobody's notebook gets the miss, so the verdict doesn't say it's saved.
      return checked.status === "checked"
        ? { ...checked, result: { ...checked.result, savedMistake: false } }
        : checked;
    },
    gradeSpokenAnswer: ({ attemptId }) =>
      Promise.resolve({
        grade: {
          attemptId,
          checked: false,
          disputeId: null,
          explanation: null,
          isCorrect: false,
          score: 0,
          transcript: "",
          words: [],
          wordsToPractice: [],
        },
        status: "graded",
      }),
  };
}
