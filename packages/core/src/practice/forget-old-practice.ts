import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { everyCompanyDb, systemDb } from "../teams/access/system-db";
import { eraseRuns } from "./_utils/erase-runs";

const DAYS_KEPT = 30;

/**
 * What was said goes after 30 days: every line, somebody's own situations whole, and the copies they showed. How
 * one ended stays with the person until they delete it.
 */
export async function forgetOldPractice({ now }: { now: Date }): Promise<number> {
  const before = new Date(now.getTime() - DAYS_KEPT * MS_PER_DAY);
  const everywhere = everyCompanyDb(prisma);
  const old = { createdAt: { lt: before } };
  const oldOwn = { ...old, NOT: { page: { equals: {} } }, situationId: null };
  const ofCompany = { organizationId: true } as const;

  const found = await Promise.all([
    everywhere.practiceLine.findMany({
      distinct: ["organizationId"],
      select: ofCompany,
      where: old,
    }),
    everywhere.practiceRun.findMany({
      distinct: ["organizationId"],
      select: ofCompany,
      where: oldOwn,
    }),
    everywhere.teamsShownPractice.findMany({
      distinct: ["organizationId"],
      select: ofCompany,
      where: { until: { lt: now } },
    }),
  ]);

  const companies = [...new Set(found.flat().map(({ organizationId }) => organizationId))];

  const forgotten = await Promise.all(
    companies.map(async (organizationId) => {
      const db = systemDb(prisma, organizationId);

      const own = await db.practiceRun.findMany({ where: oldOwn });
      const erased = await eraseRuns(db, own);

      const gone = await Promise.all([
        db.practiceLine.deleteMany({ where: old }),
        db.teamsShownPractice.deleteMany({ where: { until: { lt: now } } }),
      ]);

      return gone.reduce((total, { count }) => total + count, erased);
    }),
  );

  return forgotten.reduce((total, count) => total + count, 0);
}
