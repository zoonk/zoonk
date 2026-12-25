import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";
import { listWaitingCertificates, sentSchema } from "../proof/_utils/sent-certificate";
import { forgetFiles } from "../proof/forgotten-files";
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

/** One the company said yes to is a proof by now, and goes as proofs do. */
async function forgetSentCertificates(db: SystemDb, personIds: readonly string[]): Promise<number> {
  const waiting = await listWaitingCertificates(db);
  const theirs = new Set(personIds);

  const sent = waiting.flatMap(({ id, rows }) => {
    const { data } = sentSchema.safeParse(rows);
    return data && theirs.has(data.personId) ? [{ file: data.file, id }] : [];
  });

  await forgetFiles(
    db,
    sent.map(({ file }) => file),
  );

  const count =
    (
      await db
        .delete(tables.teamsImports)
        .where(matching.teamsImports({ id: { in: sent.map(({ id }) => id) } }))
    ).rowCount ?? 0;

  return count;
}

/**
 * What somebody answered, saved, practiced and sent with no answer goes 30 days after they left. What the company knows of them stays:
 * their finished works, and each proof for as long as a law asks for it.
 */
export async function forgetWhoLeft(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<number> {
  const db = systemDb(tx, organizationId);
  const { gone } = await findWhoIsGone(db, now);
  const userIds = gone.flatMap(({ userId }) => userId ?? []);

  const sent = await forgetSentCertificates(
    db,
    gone.map(({ id }) => id),
  );

  const [parts, saved, runs] = await Promise.all([
    db.delete(tables.teamsOwnParts).where(matching.teamsOwnParts({ userId: { in: [...userIds] } })),
    db
      .delete(tables.teamsSavedLessons)
      .where(matching.teamsSavedLessons({ userId: { in: [...userIds] } })),
    db.delete(tables.practiceRuns).where(matching.practiceRuns({ userId: { in: [...userIds] } })),
  ]);

  return sent + (parts.rowCount ?? 0) + (saved.rowCount ?? 0) + (runs.rowCount ?? 0);
}
