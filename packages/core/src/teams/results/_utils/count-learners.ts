import { MS_PER_DAY } from "@zoonk/utils/date";
import { type PeopleDb } from "../../access/company-db";

/** Of whoever has a place there today, as `countThere` counts them, so it never says more than they are. */
export async function countLearners(
  db: PeopleDb,
  { periodDays, periods, today }: { periodDays: number; periods: number; today: Date },
): Promise<number[]> {
  const length = periodDays * MS_PER_DAY;
  const end = today.getTime() + MS_PER_DAY;
  const from = new Date(end - periods * length);

  const works = await db.query.teamsWorks.findMany({
    columns: { doneOn: true, personId: true, startedOn: true },
    where: {
      OR: [{ doneOn: { gte: from } }, { startedOn: { gte: from } }],
      person: { leftOn: { isNull: true }, stays: { toDay: { isNull: true } } },
    },
  });

  const learned = works.flatMap(({ doneOn, personId, startedOn }) =>
    [doneOn, startedOn].flatMap((day) =>
      day && day >= from
        ? [`${Math.floor((day.getTime() - from.getTime()) / length)}:${personId}`]
        : [],
    ),
  );

  const counts = Map.groupBy(new Set(learned), (key) => Number(key.split(":")[0]));
  return Array.from({ length: periods }, (_, period) => counts.get(period)?.length ?? 0);
}
