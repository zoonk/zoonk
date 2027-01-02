import "server-only";
import { matching, tables } from "@zoonk/db";
import { type Deleting, deleteBatch } from "./delete-batch";
import { deleteSchoolFiles } from "./school-files";

const BATCH = 200;

/**
 * Photos of what was on the board, from school years that ended before a day. One may have a child in it, so a class
 * with somebody who's held keeps its own. Files go before the rows that name them, so one that couldn't be deleted is
 * found again.
 */
export async function forgetBoards({
  endedBefore,
  ...deleting
}: Deleting & {
  /** Null for every year's. */
  endedBefore: Date | null;
}): Promise<number> {
  let count = 0;
  let found: number;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each batch is what the one before left.
    const batch = await deleteBatch(deleting, async ({ db, heldIds }) => {
      const sessions = await db.query.classSessions.findMany({
        columns: { id: true, photoUrls: true },
        limit: BATCH,
        orderBy: { id: "asc" },
        where: {
          classSubject: {
            schoolClass: {
              NOT: { enrollments: { personId: { in: heldIds } } },
              ...(endedBefore && { year: { endsOn: { lt: endedBefore } } }),
            },
          },
          photoUrls: { ne: [] },
        },
      });

      await deleteSchoolFiles({
        paths: sessions.flatMap(({ photoUrls }) => photoUrls),
        schoolId: deleting.schoolId,
      });

      await db
        .update(tables.classSessions)
        .set({ photoUrls: [] })
        .where(matching.classSessions({ id: { in: sessions.map(({ id }) => id) } }));

      return sessions.length;
    });

    found = batch ?? 0;
    count += found;
  } while (found === BATCH);

  return count;
}
