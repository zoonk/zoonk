import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../../access/system-db";
import { findPeopleByName } from "./find-by-name";

const MAX_FOUND = 20;

/** Whoever works there today, by a part of their name. Nothing else of them leaves here. */
export async function findPresentNames(
  db: TransactionClient,
  { organizationId, search }: { organizationId: string; search: string },
): Promise<{ id: string; name: string }[]> {
  const people = await findPeopleByName(systemDb(db, organizationId), search);
  return people.slice(0, MAX_FOUND);
}
