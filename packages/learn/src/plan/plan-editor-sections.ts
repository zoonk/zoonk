import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";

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

/** A finished plan has nothing left to adjust; every other one has its practice. */
export function hasPlanChoices({ state }: Pick<PlanPathView, "state">): boolean {
  return state !== "finished";
}
