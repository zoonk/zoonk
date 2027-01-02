"use client";

import { isDrawnBoard } from "../_utils/drawn-steps";
import { isLanguageStep } from "../_utils/lesson-steps";
import { DrawnBoardView } from "../drawn/drawn-board";
import { heardParts } from "../heard/heard-parts";
import { type HeardStep, isHeardStep } from "../heard/heard-step";
import { ActivityStepView } from "./activity-step-view";
import { CheckStepView } from "./check-step";
import { ExerciseStepView } from "./exercise-step";
import { ExplanationStepView } from "./explanation-step";
import { HookStepView } from "./hook-step";
import { type LessonStepViewProps } from "./lesson-step-view-props";
import { SpokenAnswerStepView } from "./spoken-answer-step";
import { SummaryStepView } from "./summary-step";
import { TypedAnswerStepView } from "./typed-answer-step";
import { WorkedExampleStepView } from "./worked-example-step";

function HeardView(props: LessonStepViewProps<HeardStep>) {
  const { HeardStepView } = heardParts.useRequiredModule();
  return <HeardStepView {...props} />;
}

export function LessonStepView(props: LessonStepViewProps) {
  const { step } = props;

  if (isLanguageStep(step)) {
    return <ExerciseStepView {...props} step={step} />;
  }

  if (isHeardStep(step)) {
    return <HeardView {...props} step={step} />;
  }

  switch (step.kind) {
    case "activity":
      return isDrawnBoard(step) ? (
        <DrawnBoardView {...props} step={step} />
      ) : (
        <ActivityStepView {...props} step={step} />
      );
    case "check":
      return <CheckStepView {...props} step={step} />;
    case "explanation":
      return <ExplanationStepView {...props} step={step} />;
    case "hook":
      return <HookStepView {...props} step={step} />;
    case "spokenAnswer":
      return <SpokenAnswerStepView {...props} step={step} />;
    case "summary":
      return <SummaryStepView {...props} step={step} />;
    case "typedAnswer":
      return <TypedAnswerStepView {...props} step={step} />;
    case "workedExample":
      return <WorkedExampleStepView {...props} step={step} />;
    default:
      return step satisfies never;
  }
}
