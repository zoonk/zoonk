import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";

/** A finished plan has nothing left to adjust; every other one has its practice. */
export function hasPlanChoices({ state }: Pick<PlanPathView, "state">): boolean {
  return state !== "finished";
}
