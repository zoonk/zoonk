import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { lockCompany } from "./_utils/lock-company";
import { keepOwned } from "./keep-owned";

/**
 * Whoever deletes their account stays on the list of a company until somebody takes them out, with no account behind
 * the name, and stops owning it. Every company of theirs is locked before their role is read: somebody can be making
 * them its owner at this moment.
 */
export async function leaveCompanies(tx: TransactionClient, userId: string): Promise<void> {
  const mine = await everyCompanyDb(tx).query.teamsPeople.findMany({
    columns: { organizationId: true },
    orderBy: { organizationId: "asc" },
    where: { userId },
  });

  for (const organizationId of new Set(mine.map((person) => person.organizationId))) {
    // oxlint-disable-next-line no-await-in-loop -- Each company is locked in turn, in one order.
    await leaveCompany(tx, { organizationId, userId });
  }
}

async function leaveCompany(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<void> {
  await lockCompany(tx, organizationId);

  const db = systemDb(tx, organizationId);

  await db
    .update(tables.teamsPeople)
    .set({ role: "learns" })
    .where(matching.teamsPeople({ role: "owns", userId }));

  await db.update(tables.teamsPeople).set({ userId: null }).where(matching.teamsPeople({ userId }));

  await keepOwned(tx, { now: new Date(), organizationId });
}
