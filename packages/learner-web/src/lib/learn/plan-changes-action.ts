"use server";

import { getPlanChangedSince } from "@zoonk/core/plans/get-plan-changed-since";
import { type PlanWatch, planWatchSchema } from "@zoonk/core/plans/plan-changed-since-contract";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { logRefusedInput } from "../refused-input";

const inputSchema = z.object({
  goalId: uuidSchema(),
  since: z.number().int().nonnegative(),
  watch: planWatchSchema,
});

/** A tab that can't tell, or whose goal is gone, reads itself again. */
export async function hasPlanChangedAction(
  input: Unchecked<{ goalId: string; since: number; watch: PlanWatch }>,
): Promise<boolean> {
  const parsed = inputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("hasPlanChangedAction", parsed.error);
    return true;
  }

  const result = await getPlanChangedSince(parsed.data);
  return result.status !== "ready" || result.changed;
}
