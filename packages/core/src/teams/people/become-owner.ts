import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { giveRole } from "./_utils/give-role";
import { findOwners } from "./_utils/owners";
import { readToday } from "./_utils/read-today";
import { openStay } from "./stays";

type NewOwner = { now: Date; organizationId: string; personId: string };

class CannotActError extends Error {
  override name = "CannotActError";
}

/**
 * All it takes to own a company, in the write that gives it to them: a yes, a first day that came and no
 * last one, the role and a place of their own, whatever the plan, since they're who can pay for one.
 */
async function become(tx: TransactionClient, { now, organizationId, personId }: NewOwner) {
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

  await db
    .update(tables.teamsPeople)
    .set({ leavesOn: null })
    .where(matching.teamsPeople({ id: personId }));

  await giveRole(db, { now, personId, role: "owns" });
  await openStay(tx, { hasPlace: true, now, organizationId, personId });

  const owners = await findOwners(tx, [organizationId]);

  if (!owners.some(({ id }) => id === personId)) {
    throw new CannotActError();
  }
}

/** False when they still couldn't act, as when their account went at that moment, and then nothing of it stays. */
export async function becomeOwner(tx: TransactionClient, owner: NewOwner): Promise<boolean> {
  const { error } = await safeAsync(() => tx.transaction((inner) => become(inner, owner)));

  if (error && !(error instanceof CannotActError)) {
    throw error;
  }

  return !error;
}
