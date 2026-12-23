import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { settle } from "../_shared/workflow-report";
import { writeGoalFirstStop } from "../brands/problems/first-stop-workflow";
import { type GoalRunContext } from "./goal-run-context";

/**
 * `opened` settles once the plan opens on what it will open on: the stop written for this person,
 * or its first lesson when it has none or none could be written.
 */
export function openWithFirstStop({
  context,
  inputs,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
}): { finished: Promise<unknown>; opened: Promise<unknown> } {
  if (!inputs.fromCompany) {
    return { finished: Promise.resolve(), opened: Promise.resolve() };
  }

  const opened = settle("firstStop", [writeGoalFirstStop({ ...context, goalId: inputs.goal.id })]);

  return {
    finished: opened.then(([stop]) => (stop.status === "fulfilled" ? stop.value?.() : undefined)),
    opened,
  };
}

export type FirstStop = ReturnType<typeof openWithFirstStop>;
