import { asc } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { type PeopleDb } from "../../access/company-db";

const WITHIN_DAYS = 7;

/** Whoever starts on the next day somebody does, this week. */
export async function readNewPeople(db: PeopleDb, today: Date) {
  const starting = await db.query.teamsPeople.findMany({
    columns: { firstDay: true, id: true, name: true },
    orderBy: (row) => [asc(row.firstDay), asc(row.name)],
    where: {
      approvedAt: { isNotNull: true },
      firstDay: { gt: today, lte: addDays(today, WITHIN_DAYS) },
      leftOn: { isNull: true },
    },
  });

  const day = starting[0]?.firstDay;

  if (!day) {
    return null;
  }

  const people = starting.filter(({ firstDay }) => Number(firstDay) === Number(day));
  const lookOf = await db.findLooks(people.map(({ id }) => id));

  return { day, people: people.map(({ id, name }) => ({ id, look: lookOf(id), name })) };
}
