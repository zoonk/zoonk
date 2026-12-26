import { db } from "@zoonk/db";
import "server-only";
import { systemDb } from "../access/system-db";

export async function listAccounts(organizationId: string): Promise<string[]> {
  const people = await systemDb(db, organizationId).query.teamsPeople.findMany({
    columns: { userId: true },
    where: {
      leftOn: { isNull: true },
      stays: { toDay: { isNull: true } },
      userId: { isNotNull: true },
    },
  });

  return people.flatMap(({ userId }) => userId ?? []);
}
