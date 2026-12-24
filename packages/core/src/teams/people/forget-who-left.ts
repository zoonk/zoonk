import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { addDays } from "../work/_utils/days";
import { readToday } from "./_utils/read-today";

/** A removal can be undone for this long, and what's theirs waits for them until then. */
const KEPT_DAYS = 30;

/**
 * What somebody answered and practiced at a company goes 30 days after they left it. What the company knows of
 * them stays: their finished works, and each proof until its own day.
 */
export async function forgetWhoLeft(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<number> {
  const db = systemDb(tx, organizationId);

  const people = await db.teamsPerson.findMany({
    select: { leftOn: true, userId: true },
    where: { userId: { not: null } },
  });

  const { today } = await readToday(db, now);
  const before = addDays(today, -KEPT_DAYS);

  const kept = new Set(
    people.filter(({ leftOn }) => !leftOn || leftOn >= before).map(({ userId }) => userId),
  );

  const userIds = people.flatMap(({ userId }) => (userId && !kept.has(userId) ? [userId] : []));

  const [parts, runs] = await Promise.all([
    db.teamsOwnPart.deleteMany({ where: { userId: { in: userIds } } }),
    db.practiceRun.deleteMany({ where: { userId: { in: userIds } } }),
  ]);

  return parts.count + runs.count;
}
