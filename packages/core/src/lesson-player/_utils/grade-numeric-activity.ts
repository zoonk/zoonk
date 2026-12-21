import { exactFractionDigitsFor } from "@zoonk/utils/localized-number";
import { formatMathAnswer } from "@zoonk/utils/math-answer";
import {
  checkActivityAnswer,
  getActivityRoundedAnswer,
  getCheckedAnswerDigits,
  numericSubmission,
} from "../../library/activities/activity-answers";
import { getActivityExpected } from "../../library/activities/activity-expected";
import { getActivityTemplate } from "../../library/activities/activity-templates";
import { type LessonStepAnswer } from "../contract";
import { type GradedStepAnswer } from "../grade-step-answer";
import { type PlayableTeachingStepOf } from "../playable-lesson";
import { setupReadings } from "./setup-readings";

export function gradeNumericActivity({
  answer,
  language,
  step,
}: {
  answer: Extract<LessonStepAnswer, { kind: "activity" }>;
  language: string;
  step: PlayableTeachingStepOf<"activity">;
}): GradedStepAnswer | null {
  const { check } = step.content;

  if (check.kind !== "numeric") {
    return null;
  }

  const value = numericSubmission(step.content, answer.answer);

  if (value === null) {
    return null;
  }

  const isCorrect = checkActivityAnswer(step.content, answer.answer);

  if (step.content.template === "formulaModel" && step.content.fields.setup) {
    return {
      ...setupReadings(step.content, answer.answer),
      answerText: null,
      correctAnswer: null,
      expected: null,
      feedback: check.explanation,
      isCorrect,
    };
  }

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
