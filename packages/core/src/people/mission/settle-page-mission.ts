import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { readPageSteps } from "./_utils/page-steps";

export async function endPageMission(
  tx: TransactionClient,
  { now, userId }: { now: Date; userId: string },
): Promise<void> {
  await tx
    .insert(tables.profiles)
    .values({ missionEndedAt: now, userId })
    .onConflictDoUpdate({ set: { missionEndedAt: now }, target: tables.profiles.userId });
}

/**
 * Call it in the transaction of every write that can do a step. The mission ends for good once its
 * steps are all there together, whatever they take off their page later.
 */
export async function settlePageMission(
  tx: TransactionClient,
  { userId }: { userId: string },
): Promise<void> {
  const now = new Date();
  const steps = await readPageSteps({ client: tx, now, userId });

  if (steps?.every(({ isDone }) => isDone)) {
    await endPageMission(tx, { now, userId });
  }
}
