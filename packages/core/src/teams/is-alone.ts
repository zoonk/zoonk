import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { systemDb } from "./access/system-db";

/** Whoever tries it alone writes one course, free, before anybody pays. */
export async function isAlone(db: TransactionClient, organizationId: string): Promise<boolean> {
  const people = await systemDb(db, organizationId).$count(
    tables.teamsStays,
    matching.teamsStays({ toDay: { isNull: true } }),
  );

  return people < 2;
}
