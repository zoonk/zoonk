import "server-only";
import { type TransactionClient, and, found } from "@zoonk/db";
import { canPay } from "./_utils/find-sponsor";

/**
 * Plans someone started with a company before it knew them, as a guest does. Once they accepted what
 * it sees and it pays, those plans stop taking the person's own places, as one started now would.
 * Runs in the write that saves that yes and in the one that links a guest, since either comes first.
 */
export async function sponsorHeldGoals(tx: TransactionClient, userId: string): Promise<void> {
  const own = await tx.orm.public.UsageRecord.where({
    kind: "goal",
    sponsorOrganizationId: null,
    userId,
  })
    .select("targetId")
    .all();

  const goals = await tx.orm.public.Goal.where((row) =>
    and(
      row.id.in(own.map(({ targetId }) => targetId)),
      row.organizationId.isNotNull(),
      row.userId.eq(userId),
    ),
  )
    .select("brandOpeningId", "id", "organizationId")
    .all();

  const now = new Date();

  for (const { brandOpeningId: openingId, id, organizationId } of goals) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction runs its queries in turn.
    if (organizationId && (await canPay(tx, { now, openingId, organizationId, userId }))) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction runs its queries in turn.
      await found(
        tx.orm.public.UsageRecord.where({ kind: "goal", targetId: id, userId }).updateAll({
          sponsorOrganizationId: organizationId,
        }),
      );
    }
  }
}
