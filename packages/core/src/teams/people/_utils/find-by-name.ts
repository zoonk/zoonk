import { searchByWords } from "@zoonk/utils/word-search";
import { type TeamsReads } from "../../access/door-table";

/** On the list today: somebody said yes to them, and they haven't left. */
export const WORKS_THERE = { approvedAt: { not: null }, leftOn: null } as const;

/**
 * Whoever works there and this door reaches, by the start of any of their names. Every name is read, since the
 * database can't tell that "Jose" is José.
 */
export async function findPeopleByName(
  db: { teamsPerson: Pick<TeamsReads<"TeamsPerson">, "findMany"> },
  search: string,
): Promise<{ id: string; name: string }[]> {
  const people = await db.teamsPerson.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true },
    where: WORKS_THERE,
  });

  return searchByWords(people, { search, toText: ({ name }) => name });
}
