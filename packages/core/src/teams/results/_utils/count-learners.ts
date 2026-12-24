import { MS_PER_DAY } from "@zoonk/utils/date";
import { type PeopleDb } from "../../access/company-db";

/** How many people started or finished something in each stretch of days, the one that ends today last. */
export async function countLearners(
  db: PeopleDb,
  { periodDays, periods, today }: { periodDays: number; periods: number; today: Date },
): Promise<number[]> {
  const length = periodDays * MS_PER_DAY;
  const end = today.getTime() + MS_PER_DAY;
  const from = new Date(end - periods * length);

  const works = await db.teamsWork.findMany({
    select: { doneOn: true, personId: true, startedOn: true },
    where: { OR: [{ doneOn: { gte: from } }, { startedOn: { gte: from } }] },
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
