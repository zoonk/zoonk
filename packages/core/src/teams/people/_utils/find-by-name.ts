import { type Filter } from "@zoonk/db";
import { searchByWords } from "@zoonk/utils/word-search";
import { type TeamsReads } from "../../access/door-table";
import { byName } from "./by-name";

type Named = { id: string; name: string };

export const WORKS_THERE = {
  approvedAt: { isNotNull: true },
  leftOn: { isNull: true },
} satisfies Filter<"teamsPeople">;

/**
 * By the start of any of their names. Every name is read, since the database can't tell that "Jose" is José,
 * and it takes longer to sort thousands than to hand them over.
 */
export async function findPeopleByName(
  db: { teamsPerson: Pick<TeamsReads<"TeamsPerson">, "findMany"> },
  search: string,
): Promise<Named[]> {
  const people = await db.query.teamsPeople.findMany({
    columns: { id: true, name: true },
    where: WORKS_THERE,
  });

  return searchByWords(people.toSorted(byName), { search, toText: ({ name }) => name });
}
