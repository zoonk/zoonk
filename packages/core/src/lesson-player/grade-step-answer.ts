import { exactFractionDigitsFor } from "@zoonk/utils/localized-number";
import { formatMathAnswer } from "@zoonk/utils/math-answer";
import { wordSeparator } from "@zoonk/utils/string";
import {
  checkActivityAnswer,
  getActivityRoundedAnswer,
  getCheckedAnswerDigits,
  numericSubmission,
} from "../library/activities/activity-answers";
import { getActivityExpected } from "../library/activities/activity-expected";
import { type ActivityExpected } from "../library/activities/activity-expected-answer";
import { type ActivityReadings } from "../library/activities/activity-readings";
import { getActivityTemplate } from "../library/activities/activity-templates";
import { matchActivityCredit } from "../library/activities/match-attempts";
import { displayNoteName } from "../library/activities/templates/_utils/music";
import { timelineOrder } from "../library/activities/templates/_utils/timeline";
import { type SelectedAnswer } from "../player/contracts/_utils/selected-answer-schema";
import { fillBlankSentence } from "../player/contracts/check-answer";
import { checkStepAnswer } from "../player/contracts/check-step-answer";
import { type SerializedStep } from "../player/contracts/prepare-lesson-data";
import { gradeExploration, revealPractice } from "./_utils/grade-practice";
import { type LessonStepAnswer } from "./contract";
import {
  type PlayableLanguageStep,
  type PlayableLibraryStep,
  type PlayableSpokenAnswerStep,
  type PlayableTeachingStepOf,
} from "./playable-lesson";

export { getStepSampleAnswer } from "./_utils/step-sample-answer";

export type GradedStepAnswer = {
  score?: number;
  checked?: false;
  readings?: ActivityReadings;
  answerText: string | null;
  /** The lesson's answer on a miss or another correct word-bank answer; null for its own order. */
  correctAnswer: string | null;
  /** An activity's correct end state, drawn next to the learner's answer; null for other screens. */
  expected: ActivityExpected | null;
  feedback: string | null;
  isCorrect: boolean;
};

type Grade<TAnswer extends LessonStepAnswer["kind"]> = {
  answer: Extract<LessonStepAnswer, { kind: TAnswer }>;
};

function gradeCheck({
  answer,
  step,
}: Grade<"check"> & { step: PlayableTeachingStepOf<"check"> }): GradedStepAnswer | null {
  const option = step.content.options.find((item) => item.id === answer.optionId);
  const correct = step.content.options.find((item) => item.isCorrect);

  if (!option) {
    return null;
  }

  return {
    answerText: option.text,
    correctAnswer: option.isCorrect ? null : (correct?.text ?? null),
    expected: null,
    feedback: option.reason,
    isCorrect: option.isCorrect,
  };
}

function gradeActivityChoice({
  answer,
  step,
}: Grade<"activity"> & { step: PlayableTeachingStepOf<"activity"> }): GradedStepAnswer | null {
  const { check } = step.content;

  if (check.kind !== "choice" || answer.answer.kind !== "choice") {
    return null;
  }

  const { optionId } = answer.answer;
  const option = check.options.find((item) => item.id === optionId);
  const correct = check.options.find((item) => item.isCorrect);

  if (!option) {
    return null;
  }

  return {
    answerText: option.text,
    correctAnswer: option.isCorrect ? null : (correct?.text ?? null),
    expected: getActivityExpected(step.content),
    feedback: option.reason,
    isCorrect: option.isCorrect,
  };
}

function gradeInteraction({
  answer,
  language,
  step,
}: Grade<"activity"> & {
  step: PlayableTeachingStepOf<"activity">;
  language: string;
}): GradedStepAnswer | null {
  const { content } = step;

  if (content.check.kind !== "interaction" || answer.answer.kind === "inputs") {
    return null;
  }

  const state = getActivityTemplate(content.template)?.readAnswer(content.fields, answer.answer);

  if (state !== undefined && (!state?.valid || !state.complete)) {
    return null;
  }

  const credit = matchActivityCredit(content, answer.answer);
  const isCorrect = credit !== null || checkActivityAnswer(content, answer.answer);
  const target = content.template === "keyboardFretboard" ? content.fields.target : null;

  return {
    answerText: null,
    correctAnswer:
      !isCorrect && target?.kind === "notes"
        ? target.notes.map((note) => displayNoteName(note, language)).join(", ")
        : null,
    expected: getActivityExpected(content, answer.answer),
    feedback: content.check.explanation,
    isCorrect,
    ...(state && { readings: state.readings }),
    ...(credit && { score: credit.score }),
  };
}

function gradeActivity({
  answer,
  language,
  step,
}: Grade<"activity"> & {
  language: string;
  step: PlayableTeachingStepOf<"activity">;
}): GradedStepAnswer | null {
  const { check } = step.content;

  if (step.content.template === "scene" && answer.answer.kind !== "scene") {
    return null;
  }

  if (check.kind === "explore") {
    return gradeExploration({ answer, step });
  }

  if (step.content.practice && answer.answer.kind === "revealed") {
    return revealPractice(step);
  }

  if (check.kind === "choice") {
    return gradeActivityChoice({ answer, step });
  }

  if (check.kind === "interaction") {
    return gradeInteraction({ answer, language, step });
  }

  const value = numericSubmission(step.content, answer.answer);

  if (value === null) {
    return null;
  }

  const isCorrect = checkActivityAnswer(step.content, answer.answer);
  const rounded = getActivityRoundedAnswer(step.content);

  const exactDigits = exactFractionDigitsFor({
    expected: check.answer,
    tolerance: check.tolerance,
    value,
  });

  const write = (number: number, places: number | null | undefined) =>
    formatMathAnswer({
      language,
      maximumFractionDigits: places ?? exactDigits,
      unit: check.unit ?? null,
      value: number,
    });

  const reading = getActivityTemplate(step.content.template)?.controls?.formatReading(
    step.content.fields,
    { answer: answer.answer, check, language, value },
  ) ?? {
    answerText: write(value, getCheckedAnswerDigits({ content: step.content, isCorrect, value })),
    correctAnswer: write(rounded?.value ?? check.answer, rounded?.places),
  };

  return {
    answerText: reading.answerText,
    correctAnswer: isCorrect ? null : reading.correctAnswer,
    expected: getActivityExpected(step.content),
    feedback: check.explanation,
    isCorrect,
  };
}

function findOptionText(
  options: readonly { id: string; text?: string; prompt?: string }[],
  optionId: string,
): string | null {
  const option = options.find((item) => item.id === optionId);
  return option?.text ?? option?.prompt ?? null;
}

function describeExerciseAnswer({
  answer,
  exercise,
}: {
  answer: SelectedAnswer;
  exercise: SerializedStep;
}): string | null {
  switch (answer.kind) {
    case "multipleChoice":
      return "options" in exercise.content
        ? findOptionText(exercise.content.options, answer.selectedOptionId)
        : null;
    case "fillBlank":
      return "template" in exercise.content
        ? fillBlankSentence(exercise.content.template, answer.userAnswers)
        : null;
    case "matchColumns":
      return answer.userPairs.map((pair) => `${pair.left} → ${pair.right}`).join("; ");
    case "translation":
      return (
        exercise.translationOptions.find((option) => option.id === answer.selectedOptionId)?.word ??
        null
      );
    case "reply":
      return answer.arrangedWords.join(wordSeparator(exercise.sentence?.sentence ?? ""));
    case "reading":
    case "listening":
      return answer.arrangedWords.join(" ");
    default:
      return null;
  }
}

function isExerciseAnswer(answer: LessonStepAnswer): answer is SelectedAnswer & LessonStepAnswer {
  return !["activity", "check", "spokenAnswer", "typedAnswer"].includes(answer.kind);
}

function gradeExercise({
  answer,
  step,
}: {
  answer: LessonStepAnswer;
  step: PlayableLanguageStep;
}): GradedStepAnswer | null {
  if (!isExerciseAnswer(answer)) {
    return null;
  }

  const result = checkStepAnswer(step.exercise, answer);

  if (!result) {
    return null;
  }

  return {
    answerText: describeExerciseAnswer({ answer, exercise: step.exercise }),
    correctAnswer:
      result.isCorrect && result.isCanonicalOrder !== false ? null : result.correctAnswer,
    expected: null,
    feedback: result.feedback,
    isCorrect: result.isCorrect,
    ...(result.score !== undefined && { score: result.score }),
  };
}

export function toListeningStep({
  listening,
  step,
}: {
  listening: SerializedStep;
  step: PlayableSpokenAnswerStep;
}): PlayableLanguageStep {
  return {
    exercise: listening,
    id: step.id,
    kind: "listening",
    position: step.position,
    skillId: step.skillId,
    wordHints: null,
  };
}

/** Returns null for mismatched answers and for typed/spoken answers requiring server grading. */
export function gradeStepAnswer({
  answer,
  language,
  savedIsCorrect,
  step,
}: {
  answer: LessonStepAnswer;
  savedIsCorrect?: boolean;
  /** The lesson's language, which writes a number's unit in the answers' text. */
  language: string;
  step: PlayableLibraryStep;
}): GradedStepAnswer | null {
  if (step.kind === "check") {
    return answer.kind === "check" ? gradeCheck({ answer, step }) : null;
  }

  if (step.kind === "activity") {
    if (answer.kind !== "activity") {
      return null;
    }

    if (
      step.content.template === "timeline" &&
      step.content.check.kind === "interaction" &&
      answer.answer.kind !== "timeline"
    ) {
      // Earlier versions saved only the order. Keep the recorded verdict without inventing guesses.
      if (answer.answer.kind !== "order" || savedIsCorrect === undefined) {
        return null;
      }

      const ids = timelineOrder(step.content.fields.events);

      return {
        answerText: null,
        correctAnswer: null,
        expected: { answer: { ids, kind: "order" }, kind: "interaction" },
        feedback: step.content.check.explanation,
        isCorrect: savedIsCorrect,
      };
    }

    return gradeActivity({ answer, language, step });
  }

  if (step.kind === "spokenAnswer") {
    return step.listening
      ? gradeExercise({ answer, step: toListeningStep({ listening: step.listening, step }) })
      : null;
  }

  if ("exercise" in step) {
    return gradeExercise({ answer, step });
  }

  return null;
}
