import "server-only";
import { type TeamsPerson, type TransactionClient, desc, eq, tables } from "@zoonk/db";
import { addDays, daysBetween, latest } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { z } from "zod";
import { systemDb } from "../access/system-db";
import { giveAndTell } from "../giving/give-and-tell";
import { CLOCK, readClock } from "../messages/owe-message";
import { isInAMonth } from "../path/_utils/in-a-month";
import { moveByAway } from "../path/_utils/month-days";
import { lockPeople } from "../work/_utils/lock-people";
import { readToday } from "./_utils/read-today";

const leaveSchema = z.object({ from: z.string().nullable(), until: z.string().nullable() });

type Leave = { from: string; until: string | null };

/** A leave that's over moved their days already when it's the last one said of them, such as by the same press. */
export async function wasSaid(
  tx: TransactionClient,
  {
    away,
    organizationId,
    person,
  }: { away: Leave; organizationId: string; person: Pick<TeamsPerson, "awayFrom" | "id"> },
): Promise<boolean> {
  if (person.awayFrom) {
    return false;
  }

  const last = await systemDb(tx, organizationId).query.teamsHistories.findFirst({
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: { aboutId: person.id, what: "sayAway" },
  });

  const said = leaveSchema.safeParse(last?.after).data;
  return said?.from === away.from && said.until === away.until;
}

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
    db.query.teamsPeople.findFirst({
      where: { id: personId, leftOn: { isNull: true } },
      with: {
        ...CLOCK.with,
        works: {
          where: { doneOn: { isNull: true }, dueOn: { isNotNull: true } },
          with: { assignment: { columns: { pathId: true } } },
        },
      },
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
      if (dueOn && isInAMonth({ assignment, round })) {
        const moved = moveByAway(dueOn, { awayFrom, back, days });

        await db
          .update(tables.teamsWorks)
          .set({ dueOn: moved })
          .where(eq(tables.teamsWorks.id, id));

        return;
      }

      const givenOn = getDateInTimeZone({ date: createdAt, timeZone });
      const missed = Math.max(0, daysBetween(latest(awayFrom, givenOn), back));

      if (dueOn && dueOn >= awayFrom) {
        await db
          .update(tables.teamsWorks)
          .set({ dueOn: addDays(dueOn, missed) })
          .where(eq(tables.teamsWorks.id, id));
      }
    }),
  );

  await db
    .update(tables.teamsPeople)
    .set({ awayFrom: null, awayUntil: null })
    .where(eq(tables.teamsPeople.id, personId));

  await giveAndTell(tx, {
    now,
    organizationId,
    personIds: [personId],
    returned: { awayFrom, on: back },
  });

  return true;
}
