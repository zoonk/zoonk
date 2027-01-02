import { type TransactionClient } from "@zoonk/db";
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

  return (await systemDb(tx, organizationId).countThere()) <= 1;
}
