import { type LessonStepCheckResult } from "@zoonk/core/lesson-player/contract";
import { type GradedStepAnswer } from "@zoonk/core/lesson-player/grade-step-answer";
import { type SpokenAnswerGrade } from "@zoonk/core/library/language/spoken-answer-contract";
import { openSpokenDispute } from "@zoonk/learn/speech/spoken-dispute";
import { type LessonPlayerAction, type LessonPlayerState } from "../lesson-player-state";
import {
  type LessonRunAnswers,
  type LessonStepResult,
  type PlayableLibraryStep,
} from "../lesson-player-types";

export function replacePracticeResult(
  state: LessonPlayerState,
  action: Extract<LessonPlayerAction, { type: "practiceRetried" }>,
) {
  const { answer, result, stepId, position } = action;

  if (state.queue[position] !== stepId) {
    return state;
  }

  const first = state.firstAttempts[stepId];

  if (first && state.queue.indexOf(stepId) === position) {
    return {
      ...state,
      firstAttempts: { ...state.firstAttempts, [stepId]: { ...first, answer, result } },
    };
  }

  return {
    ...state,
    answers: { ...state.answers, [stepId]: answer },
    queue: result.isCorrect
      ? state.queue.filter((id, index) => index <= position || id !== stepId)
      : state.queue,
    results: { ...state.results, [stepId]: result },
  };
}

export const BLANK_RESULT = {
  corrections: [],
  expected: null,
  heard: null,
  keyPoints: null,
  savedMistake: false,
  score: null,
  spelling: null,
} satisfies Partial<LessonStepResult>;

export function fromLocalGrade(graded: GradedStepAnswer): LessonStepResult {
  return {
    ...BLANK_RESULT,
    answerText: graded.answerText,
    ...(graded.readings && { readings: graded.readings }),
    checked: graded.checked ?? true,
    correctAnswer: graded.correctAnswer,
    expected: graded.expected,
    feedback: graded.feedback,
    isCorrect: graded.isCorrect,
    score: graded.score ?? null,
  };
}

/** Said aloud with nobody listening: done, and neither right nor wrong. */
export const SAID_RESULT: LessonStepResult = {
  ...BLANK_RESULT,
  answerText: null,
  checked: false,
  correctAnswer: null,
  feedback: null,
  isCorrect: false,
};

export function fromServerCheck({
  answerText,
  result,
}: {
  answerText: string | null;
  result: LessonStepCheckResult;
}): LessonStepResult {
  return { ...result, answerText, heard: null };
}

/** `audio` is the take that was graded, kept for its dispute while its verdict shows. */
export function fromSpokenGrade({
  audio,
  grade,
  step,
}: {
  audio: Blob | null;
  grade: SpokenAnswerGrade;
  step: PlayableLibraryStep;
}): LessonStepResult {
  const target = step.kind === "spokenAnswer" ? step.content.targetText : null;
  const checked = grade.checked !== false;

  return {
    ...BLANK_RESULT,
    answerText: grade.transcript,
    checked,
    correctAnswer: grade.isCorrect || !checked ? null : target,
    dispute: openSpokenDispute({ audio, disputeId: grade.disputeId }),
    feedback: grade.explanation,
    heard: {
      transcript: grade.transcript,
      transcriptRomanization: grade.transcriptRomanization,
      words: grade.words,
      wordsToPractice: grade.wordsToPractice,
    },
    isCorrect: grade.isCorrect,
    score: grade.score,
  };
}

export function fromRunAnswer({
  answer,
  step,
}: {
  answer: LessonRunAnswers[number];
  step: PlayableLibraryStep;
}): LessonStepResult {
  const { answerText } = answer.result;
  const isRecording = step.kind === "spokenAnswer" && !answer.answer && answerText !== null;

  return {
    ...answer.result,
    heard: isRecording ? { transcript: answerText, words: [], wordsToPractice: [] } : null,
  };
}

/** `optionId` null reveals the answer without a guess ("I don't know yet"). */
export function revealGuess({
  optionId,
  step,
}: {
  optionId: string | null;
  step: PlayableLibraryStep;
}): LessonStepResult | null {
  if (step.kind !== "hook" || step.content.variant !== "guess") {
    return null;
  }

  const picked = step.content.options.find((option) => option.id === optionId);
  const right = step.content.options.find((option) => option.isCorrect);

  if (optionId !== null && !picked) {
    return null;
  }

  return {
    ...BLANK_RESULT,
    answerText: picked?.text ?? null,
    checked: true,
    correctAnswer: picked?.isCorrect ? null : (right?.text ?? null),
    feedback: step.content.reveal,
    isCorrect: picked?.isCorrect ?? false,
  };
}
