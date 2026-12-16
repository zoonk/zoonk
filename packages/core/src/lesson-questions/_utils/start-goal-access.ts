import { type Allowance } from "../../entitlements/contract";
import { type TutorToolOffer } from "../tutor-tool-offer-contract";

type StartGoalOffer = Extract<TutorToolOffer, { kind: "startGoal" }>;

/** Plus offers cannot unlock its own daily cap; leave that refusal to goal creation. */
export function getStartGoalAccess(allowance: Allowance | null): StartGoalOffer["access"] {
  if (!allowance || allowance.tier === "plus") {
    return "open";
  }

  const { limit, used } = allowance.activeGoals;
  const newGoalsLeft = allowance.items.find((item) => item.kind === "goal")?.remaining;
  const atGoalLimit = limit !== null && used >= limit;

  return atGoalLimit || newGoalsLeft === 0 ? "plusRequired" : "open";
}
