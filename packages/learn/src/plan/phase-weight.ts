import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import { daysBetween } from "../_utils/iso-date";

type DatedPhase = Pick<PlanPhaseView, "endDate" | "startDate">;
type WeighedPhase = DatedPhase & Pick<PlanPhaseView, "hours">;

/** Both its first and last day count: the planner's `endDate` is its last day. */
function getPhaseDays(phase: DatedPhase): number | null {
  if (!phase.startDate || !phase.endDate) {
    return null;
  }

  return Math.max(1, daysBetween(phase.startDate, phase.endDate) + 1);
}

/** Days when it has dates, else hours, so every drawing of the phases shares one scale: time. */
export function getPhaseWeight(phase: WeighedPhase): number {
  return getPhaseDays(phase) ?? Math.max(1, phase.hours);
}
