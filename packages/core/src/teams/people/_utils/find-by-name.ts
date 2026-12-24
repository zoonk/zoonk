import { searchByWords } from "@zoonk/utils/word-search";
import { type TeamsReads } from "../../access/door-table";
import { byName } from "./by-name";

type Named = { id: string; name: string };

/** On the list today: somebody said yes to them, and they haven't left. */
export const WORKS_THERE = { approvedAt: { not: null }, leftOn: null } as const;

/**
 * Whoever works there and this door reaches, by the start of any of their names. Every name is read, since the
 * database can't tell that "Jose" is José, and it takes longer to sort thousands than to hand them over.
 */
export async function findPeopleByName(
  db: { teamsPerson: Pick<TeamsReads<"TeamsPerson">, "findMany"> },
  search: string,
): Promise<Named[]> {
  const people = await db.teamsPerson.findMany({
    select: { id: true, name: true },
    where: WORKS_THERE,
  });

  return searchByWords(people.toSorted(byName), { search, toText: ({ name }) => name });
}
