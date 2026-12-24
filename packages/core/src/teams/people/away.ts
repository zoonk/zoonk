import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { systemDb } from "../access/system-db";
import { CLOCK, readClock } from "../messages/owe-message";
import { IN_A_MONTH } from "../path/_utils/in-a-month";
import { moveByAway } from "../path/_utils/month-days";
import { addDays, daysBetween, latest } from "../work/_utils/days";
import { lockPeople } from "../work/_utils/lock-people";
import { giveMissing } from "../work/give-missing";
import { readToday } from "./_utils/read-today";

/**
 * The days they were away are added to what was open, and they get what was given meanwhile. False when they
 * weren't away.
 */
export async function comeBack(
  tx: TransactionClient,
  { now, organizationId, personId }: { now: Date; organizationId: string; personId: string },
): Promise<boolean> {
  await lockPeople(tx, { organizationId, personIds: [personId] });

  const db = systemDb(tx, organizationId);

  const [person, { timeZone, today }] = await Promise.all([
    db.teamsPerson.findFirst({
      include: {
        ...CLOCK,
        works: {
          include: { assignment: { select: { pathId: true } } },
          where: { doneOn: null, dueOn: { not: null } },
        },
      },
      where: { id: personId, leftOn: null },
    }),
    readToday(db, now),
  ]);

  if (!person?.awayFrom || person.awayFrom > today) {
    return false;
  }

  const { awayFrom, awayUntil, works } = person;
  const back = awayUntil && awayUntil < today ? latest(awayUntil, awayFrom) : today;
  const { days } = readClock(person).hours;

  await Promise.all(
    works.map(async ({ assignment, createdAt, dueOn, id, round }) => {
      // Each day of a first month is one they work, so it moves by the days of work they missed.
      if (dueOn && assignment.pathId && round === IN_A_MONTH.round) {
        const moved = moveByAway(dueOn, { awayFrom, back, days });
        await db.teamsWork.updateMany({ data: { dueOn: moved }, where: { id } });
        return;
      }

      const givenOn = getDateInTimeZone({ date: createdAt, timeZone });
      const missed = Math.max(0, daysBetween(latest(awayFrom, givenOn), back));

      if (dueOn && dueOn >= awayFrom) {
        await db.teamsWork.updateMany({ data: { dueOn: addDays(dueOn, missed) }, where: { id } });
      }
    }),
  );

  await db.teamsPerson.updateMany({
    data: { awayFrom: null, awayUntil: null },
    where: { id: personId },
  });

  await giveMissing(tx, {
    now,
    organizationId,
    personIds: [personId],
    returned: { awayFrom, on: back },
  });

  return true;
}
