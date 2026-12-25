import "server-only";
import { asc, db } from "@zoonk/db";
import { systemDb } from "../access/system-db";

/** Whoever joined again is on the list twice, and goes by the name of the last time. */
export async function nameAccounts({
  organizationId,
  userIds,
}: {
  organizationId: string;
  userIds: readonly string[];
}): Promise<ReadonlyMap<string, string>> {
  const people = await systemDb(db, organizationId).query.teamsPeople.findMany({
    columns: { name: true, userId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { userId: { in: [...userIds] } },
  });

  return new Map(people.flatMap(({ name, userId }) => (userId ? [[userId, name] as const] : [])));
}
