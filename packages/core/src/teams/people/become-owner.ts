import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { giveRole } from "./_utils/give-role";
import { findOwners } from "./_utils/owners";
import { readToday } from "./_utils/read-today";
import { openStay } from "./stays";

/**
 * All it takes to own a company, in the write that gives it to them: a yes, a day that came, the role and a place of
 * their own, whatever the plan, since they're who can pay for one. When they still couldn't act, nothing of it stays.
 */
export async function becomeOwner(
  tx: TransactionClient,
  { now, organizationId, personId }: { now: Date; organizationId: string; personId: string },
): Promise<void> {
  const db = systemDb(tx, organizationId);
  const { today } = await readToday(db, now);

  await db
    .update(tables.teamsPeople)
    .set({ approvedAt: now })
    .where(matching.teamsPeople({ approvedAt: { isNull: true }, id: personId }));

  await db
    .update(tables.teamsPeople)
    .set({ firstDay: today })
    .where(matching.teamsPeople({ firstDay: { gt: today }, id: personId }));

  await giveRole(db, { now, personId, role: "owns" });
  await openStay(tx, { isOwner: true, now, organizationId, personId });

  const owners = await findOwners(tx, [organizationId]);

  if (!owners.some(({ id }) => id === personId)) {
    throw new Error("Whoever just got a company can't act as its owner, so nothing changed");
  }
}
