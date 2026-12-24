import { z } from "zod";
import { type SharedPlan } from "../library/library-contract";
import { swapSchema } from "../library/plan-content";

/** A version newer than the one a class has. */
export const newerPlanSchema = z
  .object({
    /** The words that were wrong, and what they are now. Empty when it's only better. */
    corrects: z.array(swapSchema),
    planId: z.string(),
  })
  .meta({ id: "NewerPlan" });
export type NewerPlan = z.output<typeof newerPlanSchema>;

/** A mistake put right somewhere in between is told even when a better version came after it. */
export function findNewer({
  latest,
  mine,
  plans,
  seenPlanId,
}: {
  latest: SharedPlan | null;
  mine: SharedPlan | null;
  plans: readonly SharedPlan[];
  seenPlanId: string | null;
}): NewerPlan | null {
  const seen = plans.find(({ id }) => id === seenPlanId);
  const from = Math.max(mine?.version ?? 0, seen?.version ?? 0);

  if (!latest || !mine || latest.version <= from) {
    return null;
  }

  return {
    corrects: plans
      .filter(
        ({ language, stage, version }) =>
          language === mine.language &&
          stage === mine.stage &&
          version > from &&
          version <= latest.version,
      )
      .toReversed()
      .flatMap(({ corrects }) => corrects),
    planId: latest.id,
  };
}
