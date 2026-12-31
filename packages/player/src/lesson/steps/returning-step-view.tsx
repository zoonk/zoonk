"use client";

import { isLanguageStep } from "../_utils/lesson-steps";
import { ExerciseStepView } from "./exercise-step";
import { type LessonStepViewProps } from "./lesson-step-view-props";
import { SpokenAnswerStepView } from "./spoken-answer-step";
import { TypedAnswerStepView } from "./typed-answer-step";

/** The screens a review brings words back on: core picks only these (`load-returning-lines.ts`). */
export function ReturningStepView(props: LessonStepViewProps) {
  const { step } = props;

  if (isLanguageStep(step)) {
    return <ExerciseStepView {...props} step={step} />;
  }

  if (step.kind === "spokenAnswer") {
    return <SpokenAnswerStepView {...props} step={step} />;
  }

  return step.kind === "typedAnswer" ? <TypedAnswerStepView {...props} step={step} /> : null;
}
