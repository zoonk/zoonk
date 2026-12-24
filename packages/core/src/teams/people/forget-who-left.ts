import "server-only";

import { type SystemDb, systemDb } from "../access/system-db";
import { addDays } from "../work/_utils/days";
import { readToday } from "./_utils/read-today";
import { type TransactionClient } from "@zoonk/db";

/** A removal can be undone for this long from when it was made, and what's theirs waits for them until then. */
export const KEPT_DAYS = 30;

/** Everybody ever on the list, by whether they work there, may still come back to what's theirs, or are gone. */
export async function findWhoIsGone(
  db: SystemDb,
  now: Date,
): Promise<{ gone: { id: string; userId: string | null }[]; kept: { id: string }[] }> {
  const [people, { today }] = await Promise.all([
    db.teamsPerson.findMany({
      select: {
        id: true,
        leftOn: true,
        stays: {
          orderBy: { toDay: { nulls: "last", sort: "desc" } },
          select: { toDay: true },
          take: 1,
        },
        userId: true,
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
 * What somebody answered and practiced at a company goes 30 days after they left it. What the company knows of
 * them stays: their finished works, and each proof for as long as a law asks for it.
 */
export async function forgetWhoLeft(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<number> {
  const db = systemDb(tx, organizationId);
  const { gone } = await findWhoIsGone(db, now);
  const userIds = gone.flatMap(({ userId }) => userId ?? []);

  const [parts, runs] = await Promise.all([
    db.teamsOwnPart.deleteMany({ where: { userId: { in: userIds } } }),
    db.practiceRun.deleteMany({ where: { userId: { in: userIds } } }),
  ]);

  return parts.count + runs.count;
}
