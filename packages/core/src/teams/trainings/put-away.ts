import "server-only";
import { type TransactionClient, eq, tables } from "@zoonk/db";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { giveOut } from "../giving/give-out";

/**
 * The one way a course leaves a company's list, whoever takes it off and from wherever. It leaves whoever
 * hasn't started, and whoever has finishes. Its proofs stay.
 */
export async function putAway(
  tx: TransactionClient,
  {
    now,
    organizationId,
    trainingId,
    userId,
  }: { now: Date; organizationId: string; trainingId: string; userId: string },
): Promise<void> {
  const db = systemDb(tx, organizationId);

  const stopped = await db
    .update(tables.teamsAssignments)
    .set({ stoppedAt: now })
    .where(matching.teamsAssignments({ stoppedAt: { isNull: true }, trainingId }))
    .returning();

  await db
    .update(tables.teamsTrainings)
    .set({ isOpen: false, state: "retired" })
    .where(eq(tables.teamsTrainings.id, trainingId));

  // One after another, since two of them can hold the same people.
  await stopped.reduce<Promise<unknown>>(async (earlier, { id: assignmentId }) => {
    await earlier;
    return giveOut(tx, { assignmentId, now, organizationId, userId });
  }, Promise.resolve());
}
