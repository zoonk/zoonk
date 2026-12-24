import "server-only";
import { prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";

/** The accounts of whoever works there now, for a sweep of what their cover gives them. */
export async function listAccounts(organizationId: string): Promise<string[]> {
  const people = await systemDb(prisma, organizationId).teamsPerson.findMany({
    select: { userId: true },
    where: { leftOn: null, stays: { some: { toDay: null } }, userId: { not: null } },
  });

  return people.flatMap(({ userId }) => userId ?? []);
}
