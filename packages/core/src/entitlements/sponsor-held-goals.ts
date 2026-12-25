import "server-only";
import { type TransactionClient, foundRow, matching, tables } from "@zoonk/db";
import { canPay } from "./_utils/find-sponsor";

/**
 * Plans someone started with a company before it knew them, as a guest does. Once they accepted what
 * it sees and it pays, those plans stop taking the person's own places, as one started now would.
 * Runs in the write that saves that yes and in the one that links a guest, since either comes first.
 */
export async function sponsorHeldGoals(tx: TransactionClient, userId: string): Promise<void> {
  const own = await tx.query.usageRecords.findMany({
    columns: { targetId: true },
    where: { kind: "goal", sponsorOrganizationId: { isNull: true }, userId },
  });

  const goals = await tx.query.goals.findMany({
    columns: { brandOpeningId: true, id: true, organizationId: true },
    where: {
      id: { in: own.map(({ targetId }) => targetId) },
      organizationId: { isNotNull: true },
      userId,
    },
  });

  const now = new Date();

  for (const { brandOpeningId: openingId, id, organizationId } of goals) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction runs its queries in turn.
    if (organizationId && (await canPay(tx, { now, openingId, organizationId, userId }))) {
      foundRow(
        // oxlint-disable-next-line no-await-in-loop -- One transaction runs its queries in turn.
        await tx
          .update(tables.usageRecords)
          .set({ sponsorOrganizationId: organizationId })
          .where(matching.usageRecords({ kind: "goal", targetId: id, userId }))
          .returning({ id: tables.usageRecords.id }),
      );
    }
  }
}
