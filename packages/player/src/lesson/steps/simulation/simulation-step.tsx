"use client";

import { isCaseStep } from "../../_utils/case-progress";
import { type LessonStepViewProps, type StepOf } from "../lesson-step-view-props";
import { CaseScreenView } from "./case/case-screen";
import { isSimulationStep } from "./simulation-progress";
import { SimulationRuleView } from "./simulation-rule";
import { SimulationRunView } from "./simulation-run";
import { SimulationTwistView } from "./simulation-twist";
import { SimulationWayBackView } from "./simulation-way-back";

export function SimulationStepView(props: LessonStepViewProps<StepOf<"simulation">>) {
  const { step } = props;

  if (isCaseStep(step)) {
    return <CaseScreenView {...props} step={step} />;
  }

  if (!isSimulationStep(step)) {
    return null;
  }

  const situationProps = { ...props, step };

  switch (step.content.screen.kind) {
    case "run":
      return <SimulationRunView {...situationProps} />;
    case "wayBack":
      return <SimulationWayBackView {...situationProps} />;
    case "rule":
      return <SimulationRuleView {...situationProps} />;
    case "twist":
      return <SimulationTwistView {...situationProps} />;
    default:
      return step.content.screen satisfies never;
  }
}
