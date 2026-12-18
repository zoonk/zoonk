"use client";

import { type LessonStepViewProps } from "../lesson-step-view-props";
import { type SimulationStep } from "./simulation-progress";
import { SimulationRuleView } from "./simulation-rule";
import { SimulationRunView } from "./simulation-run";
import { SimulationTwistView } from "./simulation-twist";
import { SimulationWayBackView } from "./simulation-way-back";

export function SimulationStepView(props: LessonStepViewProps<SimulationStep>) {
  const { screen } = props.step.content;

  switch (screen.kind) {
    case "run":
      return <SimulationRunView {...props} />;
    case "wayBack":
      return <SimulationWayBackView {...props} />;
    case "rule":
      return <SimulationRuleView {...props} />;
    case "twist":
      return <SimulationTwistView {...props} />;
    default:
      return screen satisfies never;
  }
}
