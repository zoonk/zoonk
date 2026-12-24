import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../../access/system-db";

const MAX_FOUND = 20;

/** Whoever works there today, by a part of their name. Nothing else of them leaves here. */
export async function findPresentNames(
  db: TransactionClient,
  { organizationId, search }: { organizationId: string; search: string },
): Promise<{ id: string; name: string }[]> {
  const people = await systemDb(db, organizationId).teamsPerson.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true },
    take: MAX_FOUND,
    where: {
      approvedAt: { not: null },
      leftOn: null,
      name: { contains: search, mode: "insensitive" },
    },
  });

  return people.map(({ id, name }) => ({ id, name }));
}
