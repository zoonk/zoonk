import "server-only";
import { type Filter, db, eq, jsonAt, lt, sql, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { matching } from "../teams/access/matching";
import { type SystemDb, everyCompanyDb, systemDb } from "../teams/access/system-db";
import { eraseRuns } from "./_utils/erase-runs";
import { runResultSchema } from "./practice-run";

const DAYS_KEPT = 30;

/** A night after a busy month has thousands, and a write for each at once would leave no connection. */
const REVIEWS_AT_ONCE = 5;

const HAS_REVIEW = {
  RAW: (row) => sql`${row.result} #>> '{review,title}' > ''`,
} satisfies Filter<"practiceRuns">;

/**
 * A review quotes the talk, so it goes with the first of its lines: a practice somebody went back into is newer
 * than they are. What it says about the lessons they need is the course's, and stays.
 */
async function forgetReviews(client: SystemDb, before: Date): Promise<number> {
  const runs = await client.query.practiceRuns.findMany({
    where: { ...HAS_REVIEW, lines: { createdAt: { lt: before } } },
  });

  await chunk(runs, REVIEWS_AT_ONCE).reduce<Promise<unknown>>(async (earlier, some) => {
    await earlier;

    return Promise.all(
      some.map(async ({ id, result: saved }) => {
        const { review, ...result } = runResultSchema.parse(saved);

        await client
          .update(tables.practiceRuns)
          .set({
            result: {
              ...result,
              review: review && { ...review, note: null, title: "", tryThis: "" },
            },
          })
          .where(eq(tables.practiceRuns.id, id));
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
  const everywhere = everyCompanyDb(db);
  const old = { createdAt: { lt: before } } satisfies Filter<"practiceLines">;

  const oldOwn = {
    ...old,
    NOT: { RAW: (row) => jsonAt(row.page).eq({}) },
    situationId: { isNull: true },
  } satisfies Filter<"practiceRuns">;

  const ofCompany = { by: ["organizationId"] } as const;

  const found = await Promise.all([
    everywhere.$groups(tables.practiceLines, ofCompany, matching.practiceLines(old)),
    everywhere.$groups(tables.practiceRuns, ofCompany, matching.practiceRuns(oldOwn)),
    everywhere.$groups(
      tables.teamsShownPractices,
      ofCompany,
      lt(tables.teamsShownPractices.until, now),
    ),
  ]);

  const companies = [...new Set(found.flat().map(({ organizationId }) => organizationId))];

  const forgotten = await Promise.all(
    companies.map(async (organizationId) => {
      const client = systemDb(db, organizationId);

      const own = await client.query.practiceRuns.findMany({ where: oldOwn });
      const erased = await eraseRuns(client, own);

      // Before the lines, which say whose review it is.
      const reviewed = await forgetReviews(client, before);

      const gone = await Promise.all([
        client.delete(tables.practiceLines).where(matching.practiceLines(old)),
        client
          .delete(tables.teamsShownPractices)
          .where(matching.teamsShownPractices({ until: { lt: now } })),
      ]);

      return gone.reduce((total, { rowCount }) => total + (rowCount ?? 0), erased + reviewed);
    }),
  );

  return forgotten.reduce((total, count) => total + count, 0);
}
