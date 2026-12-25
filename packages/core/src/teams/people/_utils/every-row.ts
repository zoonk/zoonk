import { type PeopleDb } from "../../access/company-db";

/** Whoever joined again has a row for each time, and what one of them proves counts for the row they have now. */
export async function findEveryRow(
  { teamsPerson }: { teamsPerson: Pick<PeopleDb["teamsPerson"], "findMany"> },
  personIds: readonly string[],
): Promise<string[]> {
  const people = await teamsPerson.findMany({
    select: { userId: true },
    where: { id: { in: [...personIds] } },
  });

  const rows = await teamsPerson.findMany({
    select: { id: true },
    where: { userId: { in: people.flatMap(({ userId }) => userId ?? []) } },
  });

  return [...new Set([...personIds, ...rows.map(({ id }) => id)])];
}
