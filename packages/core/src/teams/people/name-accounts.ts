import "server-only";
import { prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";

/** Whoever joined again is on the list twice, and goes by the name of the last time. */
export async function nameAccounts({
  organizationId,
  userIds,
}: {
  organizationId: string;
  userIds: readonly string[];
}): Promise<ReadonlyMap<string, string>> {
  const people = await systemDb(prisma, organizationId).teamsPerson.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { name: true, userId: true },
    where: { userId: { in: [...userIds] } },
  });

  return new Map(people.flatMap(({ name, userId }) => (userId ? [[userId, name] as const] : [])));
}
