import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { saveMetadataInTransaction } from "./goal-metadata";

/** Pauses the active goal a new one takes the place of. False when there's none by that id to pause. */
export async function pauseGoal(
  tx: TransactionClient,
  {
    goalId,
    organizationId,
    userId,
  }: { goalId: string; organizationId: string | null; userId: string },
): Promise<boolean> {
  const goal = await tx.query.goals.findFirst({
    where: {
      id: goalId,
      kind: { ne: "explain" },
      ...(organizationId && { organizationId }),
      status: "active",
      userId,
    },
  });

  if (goal) {
    await saveMetadataInTransaction(tx, { goal, input: { status: "paused" }, userId });
  }

  return Boolean(goal);
}
