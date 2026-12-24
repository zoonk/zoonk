import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "./access/system-db";

/** Whoever tries it alone writes one course, free, before anybody pays. */
export async function isAlone(db: TransactionClient, organizationId: string): Promise<boolean> {
  const people = await systemDb(db, organizationId).teamsStay.count({ where: { toDay: null } });
  return people < 2;
}
