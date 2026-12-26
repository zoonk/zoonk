import "server-only";
import { type TransactionClient, eq, matching, sql, tables } from "@zoonk/db";

const { heldMicros, onceMade, settledMicros } = tables.brandHolds;

/** What its calls used so far. While they wait for the work to be there, nothing has them on a bill. */
const USED = sql`COALESCE(${settledMicros}, 0)`;

export type Held = {
  /** What the work may still take, or all of it while its calls wait. */
  leftMicros: bigint;
  organizationId: string;
  /** The plan that admitted it, which alone pays for it. */
  subscriptionId: string;
  /** The part of that which was used already. */
  waitingMicros: bigint;
};

/**
 * What's set aside for all the work going on, whichever month it began in: a month that turns meanwhile changes
 * nothing. Read it under the bill's lock to admit more.
 */
export async function listHeld(
  tx: TransactionClient,
  organizationIds: readonly string[],
): Promise<Held[]> {
  const rows = await tx
    .select({
      leftMicros: sql<string>`SUM(CASE WHEN ${onceMade} THEN GREATEST(${heldMicros}, ${USED}) ELSE GREATEST(${heldMicros} - ${USED}, 0) END)`,
      organizationId: tables.brandPeriods.organizationId,
      subscriptionId: tables.brandPeriods.subscriptionId,
      waitingMicros: sql<string>`SUM(CASE WHEN ${onceMade} THEN ${USED} ELSE 0 END)`,
    })
    .from(tables.brandHolds)
    .innerJoin(tables.brandPeriods, eq(tables.brandPeriods.id, tables.brandHolds.periodId))
    .where(
      matching.brandHolds({
        period: { organizationId: { in: [...organizationIds] } },
        settledAt: { isNull: true },
      }),
    )
    .groupBy(tables.brandPeriods.organizationId, tables.brandPeriods.subscriptionId);

  return rows.map(({ leftMicros, waitingMicros, ...row }) => ({
    ...row,
    leftMicros: BigInt(leftMicros),
    waitingMicros: BigInt(waitingMicros),
  }));
}

export const sumHeld = (held: readonly Held[]): bigint =>
  held.reduce((sum, { leftMicros }) => sum + leftMicros, 0n);
