import "server-only";
import { type TransactionClient, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";

type Asked = { contractId: string; day: Date };

/**
 * Whatever changes a contract's payments takes this first, after the bill's lock, so a month closing, a payment
 * marked as received and a contract cut short never work from what another is changing.
 */
export async function lockContract(tx: TransactionClient, contractId: string): Promise<void> {
  await tx.execute(
    sql`SELECT id FROM organization_contracts WHERE id = ${contractId}::uuid FOR UPDATE`,
  );
}

/** Two payments of a contract are never due on the same day, and one that was received stays as it is. */
async function findFreeDay(tx: TransactionClient, { contractId, day }: Asked): Promise<Date> {
  const taken = await tx.query.contractPayments.findMany({
    columns: { dueOn: true },
    where: { contractId, dueOn: { gte: day } },
  });

  const days = new Set(taken.map(({ dueOn }) => dueOn.getTime()));
  const isFree = (offset: number) => !days.has(addDays(day, offset).getTime());

  const offset =
    Array.from({ length: days.size + 1 }, (_, index) => index).find((index) => isFree(index)) ?? 0;

  return addDays(day, offset);
}

/** What a month added goes on the next payment nobody made yet, from its day on, or on one of its own. */
export async function addToPayments(
  tx: TransactionClient,
  { contractId, day, owed }: Asked & { owed: bigint },
): Promise<void> {
  await lockContract(tx, contractId);

  // One without an amount from before this day was for a month cut by the last day that was agreed, which the
  // contract went on past. That whole month is counted now.
  await tx
    .delete(tables.contractPayments)
    .where(
      matching.contractPayments({
        amount: { isNull: true },
        contractId,
        dueOn: { lt: day },
        paidOn: { isNull: true },
      }),
    );

  const next = await tx.query.contractPayments.findFirst({
    orderBy: { dueOn: "asc" },
    where: { contractId, dueOn: { gte: day }, paidOn: { isNull: true } },
  });

  if (next && (owed > 0n || next.dueOn.getTime() === day.getTime())) {
    foundRow(
      await tx
        .update(tables.contractPayments)
        .set({
          amount: (next.amount ?? 0n) + owed,
          extra: sql`${tables.contractPayments.extra} + ${owed}`,
        })
        .where(eq(tables.contractPayments.id, next.id))
        .returning({ id: tables.contractPayments.id }),
    );
  } else if (owed > 0n) {
    const dueOn = await findFreeDay(tx, { contractId, day });

    await tx
      .insert(tables.contractPayments)
      .values({ amount: owed, contractId, dueOn, extra: owed });
  }
}

/**
 * The contract's last day changed. What was agreed for later is no longer asked for, and what months that ended
 * already added is asked for on the last day, with whatever its last month still adds.
 */
export async function endPayments(
  tx: TransactionClient,
  {
    contractId,
    hasMonths,
    lastDay,
  }: {
    contractId: string;
    /** False for one that never starts, or whose last month was just counted. */
    hasMonths: boolean;
    lastDay: Date;
  },
): Promise<void> {
  await lockContract(tx, contractId);

  const later = await tx.query.contractPayments.findMany({
    where: { contractId, dueOn: { gt: lastDay }, paidOn: { isNull: true } },
  });

  await tx
    .delete(tables.contractPayments)
    .where(matching.contractPayments({ id: { in: later.map(({ id }) => id) } }));

  const owed = later.reduce((sum, { extra }) => sum + extra, 0n);

  if (owed > 0n) {
    await addToPayments(tx, { contractId, day: lastDay, owed });
  }

  // A price for each person still has its last month to count, and our team sees when that's due.
  if (hasMonths && later.some(({ amount }) => amount === null)) {
    await tx
      .insert(tables.contractPayments)
      .values([{ contractId, dueOn: lastDay }])
      .onConflictDoNothing();
  }
}
