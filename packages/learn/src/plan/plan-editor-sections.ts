import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { type PlanGoal } from "./plan-context";

export type PlanEditorSection = "audience";

export function getEditorSectionId(section: PlanEditorSection): string {
  return `plan-editor-${section}`;
}

export function findSectionControl(section: PlanEditorSection): HTMLElement | null {
  return (
    document
      .querySelector(`#${getEditorSectionId(section)}`)
      ?.querySelector<HTMLElement>(
        "input:not([type=hidden]), button, select, textarea, [tabindex]:not([tabindex='-1'])",
      ) ?? null
  );
}

/** Whether the plan gives the learner anything to choose: a finished plan, or one with nothing to adjust, has no editor. */
export function hasPlanChoices({ goal, plan }: { goal: PlanGoal; plan: PlanPathView }): boolean {
  if (plan.state === "finished") {
    return false;
  }

  return (
    goal.kind === "exam" ||
    goal.kind === "language" ||
    plan.tools.length > 0 ||
    Boolean(plan.bases?.items.length || goal.audience || goal.contentCountry?.editable)
  );
}
