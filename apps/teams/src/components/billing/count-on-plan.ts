import { type Offer } from "@/lib/billing";

/** One person alone is free, and from the second on everybody counts. */
export const SMALLEST_TEAM = 2;

/** Everybody the first bill is for: whoever got a yes comes in the moment the plan starts. */
export function countOnPlan(
  { people, waiting }: Pick<Offer, "people" | "waiting">,
  added = 0,
): number {
  return Math.max(people + waiting + added, SMALLEST_TEAM);
}
