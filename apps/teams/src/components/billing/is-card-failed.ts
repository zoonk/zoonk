import { type Bill } from "@/lib/billing";

type Plan = Bill["plan"];

/** Something isn't paid, so that amount is the one to read, and the month that's going on isn't. */
export function isCardFailed(plan: Plan): boolean {
  return plan.kind === "card" && (plan.isPaused || plan.paidBy !== null);
}
