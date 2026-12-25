import { type LessonPlayerState, getCurrentStep } from "../lesson-player-state";
import { type LessonStepResult } from "../lesson-player-types";
import { BLANK_RESULT } from "./lesson-results";

export function fromSampleAnswer(sampleAnswer: string): LessonStepResult {
  return {
    ...BLANK_RESULT,
    answerText: null,
    checked: false,
    correctAnswer: sampleAnswer,
    feedback: null,
    isCorrect: false,
  };
}

export function showSampleAnswer(state: LessonPlayerState, stepId: string): LessonPlayerState {
  const step = getCurrentStep(state);

  if (state.phase !== "playing" || step?.id !== stepId || step.kind !== "typedAnswer") {
    return state;
  }

  return {
    ...state,
    checkFailed: false,
    checkIssue: null,
    failedTake: undefined,
    phase: "feedback",
    results: { ...state.results, [stepId]: fromSampleAnswer(step.content.sampleAnswer) },
    skippedWritingStepIds: [...new Set([...state.skippedWritingStepIds, stepId])],
  };
}
