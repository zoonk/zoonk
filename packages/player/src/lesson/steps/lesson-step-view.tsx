"use client";

import { QuestionSkeleton } from "@zoonk/learn/_components/task-layout";
import { Suspense } from "react";
import { isLanguageStep } from "../_utils/lesson-steps";
import { ActivityStepView } from "./activity-step-view";
import { ChallengeStepView } from "./challenge/challenge-step";
import { CheckStepView } from "./check-step";
import { ExerciseStepView } from "./exercise-step";
import { ExplanationStepView } from "./explanation-step";
import { HookStepView } from "./hook-step";
import { type LessonStepViewProps, type StepOf } from "./lesson-step-view-props";
import { simulationView } from "./simulation/on-demand";
import { SpokenAnswerStepView } from "./spoken-answer-step";
import { SummaryStepView } from "./summary-step";
import { TypedAnswerStepView } from "./typed-answer-step";
import { WorkedExampleStepView } from "./worked-example-step";

function SimulationStep(props: LessonStepViewProps<StepOf<"simulation">>) {
  const { SimulationStepView } = simulationView.useRequiredModule();
  return <SimulationStepView {...props} />;
}

export function LessonStepView(props: LessonStepViewProps) {
  const { step } = props;

  if (isLanguageStep(step)) {
    return <ExerciseStepView {...props} step={step} />;
  }

  switch (step.kind) {
    case "activity":
      return <ActivityStepView {...props} step={step} />;
    case "challenge":
      return <ChallengeStepView {...props} step={step} />;
    case "check":
      return <CheckStepView {...props} step={step} />;
    case "explanation":
      return <ExplanationStepView {...props} step={step} />;
    case "hook":
      return <HookStepView {...props} step={step} />;
    case "simulation":
      return (
        <Suspense fallback={<QuestionSkeleton />}>
          <SimulationStep {...props} step={step} />
        </Suspense>
      );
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
