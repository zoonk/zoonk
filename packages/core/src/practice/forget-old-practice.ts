import "server-only";
import { prisma } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type SystemDb, everyCompanyDb, systemDb } from "../teams/access/system-db";
import { eraseRuns } from "./_utils/erase-runs";
import { runResultSchema } from "./practice-run";

const DAYS_KEPT = 30;

/** A night after a busy month has thousands, and a write for each at once would leave no connection. */
const REVIEWS_AT_ONCE = 5;

/** A review always has a title until it's forgotten. */
const HAS_REVIEW = { result: { gt: "", path: ["review", "title"] } };

/**
 * A review quotes the talk, so it goes with the first of its lines: a practice somebody went back into is newer
 * than they are. What it says about the lessons they need is the course's, and stays.
 */
async function forgetReviews(db: SystemDb, before: Date): Promise<number> {
  const runs = await db.practiceRun.findMany({
    where: { ...HAS_REVIEW, lines: { some: { createdAt: { lt: before } } } },
  });

  await chunk(runs, REVIEWS_AT_ONCE).reduce<Promise<unknown>>(async (earlier, some) => {
    await earlier;

    return Promise.all(
      some.map(async ({ id, result: saved }) => {
        const { review, ...result } = runResultSchema.parse(saved);

        await db.practiceRun.updateMany({
          data: {
            result: {
              ...result,
              review: review && { ...review, note: null, title: "", tryThis: "" },
            },
          },
          where: { id },
        });
      }),
    );
  }, Promise.resolve());

  return runs.length;
}

/**
 * What was said goes after 30 days: every line, what a review says of them, somebody's own situations whole, and
 * the copies they showed. How one ended stays with the person until they delete it.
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

      // Before the lines, which say whose review it is.
      const reviewed = await forgetReviews(db, before);

      const gone = await Promise.all([
        db.practiceLine.deleteMany({ where: old }),
        db.teamsShownPractice.deleteMany({ where: { until: { lt: now } } }),
      ]);

      return gone.reduce((total, { count }) => total + count, erased + reviewed);
    }),
  );

  return forgotten.reduce((total, count) => total + count, 0);
}
