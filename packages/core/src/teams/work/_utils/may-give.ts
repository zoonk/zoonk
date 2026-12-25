import { type TransactionClient, matching, tables } from "@zoonk/db";
import { systemDb } from "../../access/system-db";
import { hasLivePlan } from "../../has-live-plan";

/** Nothing new comes from a company that's closed or doesn't pay, but for somebody who's there alone. */
export async function mayGive(
  tx: TransactionClient,
  { closedAt, now, organizationId }: { closedAt: Date | null; now: Date; organizationId: string },
): Promise<boolean> {
  if (closedAt) {
    return false;
  }

  if (await hasLivePlan(organizationId, { db: tx, now })) {
    return true;
  }

  const there = await systemDb(tx, organizationId).$count(
    tables.teamsStays,
    matching.teamsStays({ toDay: { isNull: true } }),
  );

  return there <= 1;
}
