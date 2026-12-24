import "server-only";
import { DbNull, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { UNDO_DAYS } from "./_utils/list-contract";

/** The names and emails a list brought go once it can't be undone, added or not. Its people stay. */
export async function forgetOldLists({ now }: { now: Date }): Promise<number> {
  const before = new Date(now.getTime() - UNDO_DAYS * MS_PER_DAY);

  const old = {
    OR: [{ appliedAt: { lt: before } }, { appliedAt: null, createdAt: { lt: before } }],
    kind: "people" as const,
    rows: { not: DbNull },
  };

  const companies = await everyCompanyDb(prisma).teamsImport.findMany({
    distinct: ["organizationId"],
    select: { organizationId: true },
    where: old,
  });

  const forgotten = await Promise.all(
    companies.map(({ organizationId }) =>
      systemDb(prisma, organizationId).teamsImport.updateMany({
        data: { made: DbNull, rows: DbNull },
        where: old,
      }),
    ),
  );

  return forgotten.reduce((total, { count }) => total + count, 0);
}
