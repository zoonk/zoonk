import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../../access/system-db";
import { type OpenedStay, openStay } from "../../people/stays";

/** Whoever this account is there already. Null when it's nobody. */
export async function openMine(
  tx: TransactionClient,
  { now, organizationId, userId }: { now: Date; organizationId: string; userId: string },
): Promise<OpenedStay | null> {
  const mine = await systemDb(tx, organizationId).query.teamsPeople.findFirst({
    where: { leftOn: { isNull: true }, userId },
  });

  return mine ? openStay(tx, { now, organizationId, personId: mine.id }) : null;
}
