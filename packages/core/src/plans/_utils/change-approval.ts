import { type PlanEffect, needsApproval } from "../planner/plan-effect";

/** `never` is for a fact that leaves the learner nothing to decide. */
export type ChangeApproval = "always" | "never" | "whenLarge";

/** Whether a change applies at once instead of waiting for the learner's answer. */
export function appliesAtOnce({
  approval,
  deepening,
  effect,
  officialDate,
}: {
  approval: ChangeApproval;
  deepening: boolean;
  effect: PlanEffect;
  officialDate: unknown;
}): boolean {
  return (
    approval === "never" ||
    (approval === "whenLarge" && !deepening && !officialDate && !needsApproval(effect))
  );
}
