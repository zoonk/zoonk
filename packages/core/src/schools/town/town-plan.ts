import { type SchoolPlan } from "../plans/school-plan";

/**
 * What a school has once it leaves its town: a plan of its own, days to pick one, or neither, since it had those
 * days already.
 */
export const AFTER_TOWN = ["days", "none", "own"] as const;

/**
 * The one answer for what the school is told before it leaves and for what it gets. A town's plan that's over still
 * counts while the school lives on what's left of it.
 */
export function readAfterTown({
  daysAfterTownAt,
  plan: { signedById, state },
  townId,
}: {
  /** When it was given those days before. */
  daysAfterTownAt: Date | null;
  plan: Pick<SchoolPlan, "signedById" | "state">;
  townId: string;
}): (typeof AFTER_TOWN)[number] {
  if (signedById !== townId || state === "closed") {
    return "own";
  }

  return daysAfterTownAt ? "none" : "days";
}
