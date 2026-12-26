import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";
import { readToday } from "./_utils/read-today";

/** A removal can be undone for this long from when it was made, and what's theirs waits for them until then. */
export const KEPT_DAYS = 30;

export async function findWhoIsGone(
  db: SystemDb,
  now: Date,
): Promise<{ gone: { id: string; userId: string | null }[]; kept: { id: string }[] }> {
  const [people, { today }] = await Promise.all([
    db.query.teamsPeople.findMany({
      columns: { id: true, leftOn: true, userId: true },
      with: {
        stays: {
          columns: { toDay: true },
          limit: 1,
          orderBy: (row, { sql }) => sql`${row.toDay} desc nulls last`,
        },
      },
    }),
    readToday(db, now),
  ]);

  const before = addDays(today, -KEPT_DAYS);

  // The day they stopped working there, never one somebody said later that had already passed.
  const isPast = ({ leftOn, stays: [last] }: (typeof people)[number]) =>
    leftOn !== null && (last?.toDay ?? leftOn) < before;

  // Whoever left and joined again later is on the list twice, with one account.
  const accounts = new Set(
    people.filter((person) => !isPast(person)).flatMap(({ userId }) => userId ?? []),
  );

  const isGone = (person: (typeof people)[number]) =>
    isPast(person) && !(person.userId && accounts.has(person.userId));

  return {
    gone: people.filter((person) => isGone(person)),
    kept: people.filter((person) => !isGone(person)),
  };
}

/**
 * What's the person's own goes 30 days after they left: what they answered, saved and practiced. What the company knows
 * of them stays until the company deletes it (`delete-records.ts`), and no job of ours ever does.
 */
export async function forgetWhoLeft(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<number> {
  const db = systemDb(tx, organizationId);
  const { gone } = await findWhoIsGone(db, now);
  const userIds = gone.flatMap(({ userId }) => userId ?? []);

  const [parts, saved, runs] = await Promise.all([
    db.delete(tables.teamsOwnParts).where(matching.teamsOwnParts({ userId: { in: [...userIds] } })),
    db
      .delete(tables.teamsSavedLessons)
      .where(matching.teamsSavedLessons({ userId: { in: [...userIds] } })),
    db.delete(tables.practiceRuns).where(matching.practiceRuns({ userId: { in: [...userIds] } })),
  ]);

  return (parts.rowCount ?? 0) + (saved.rowCount ?? 0) + (runs.rowCount ?? 0);
}
