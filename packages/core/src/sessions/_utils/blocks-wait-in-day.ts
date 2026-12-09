import { type TransactionClient } from "@zoonk/db";
import { hasSavedPath } from "../../plans/path/compute-path";

/**
 * Only a plan still laid out on dates orders a day's blocks. On a path a block is gated by its stop
 * being open or its lessons being done, never by what else the day's record holds.
 */
export async function waitsInDay(
  client: Pick<TransactionClient, "plan">,
  goalId: string | null,
): Promise<boolean> {
  if (!goalId) {
    return true;
  }

  const plan = await client.plan.findUnique({ select: { inputsKey: true }, where: { goalId } });
  return !hasSavedPath(plan?.inputsKey ?? null);
}
