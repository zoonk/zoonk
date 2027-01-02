import "server-only";
import { type SchoolPerson } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";

/** Who somebody is now: the record that was kept, when this one was joined to it. */
export function toKeptId({ id, mergedIntoId }: Pick<SchoolPerson, "id" | "mergedIntoId">): string {
  return mergedIntoId ?? id;
}

/**
 * Everyone this person turned out to be: their own id, and those joined to it since. Classes, adults and what anybody wrote
 * about them are all on the one that was kept (`joinPeople`). How they log in, what's on the record itself, and what the
 * kept one had too stay where they were, so a read of those asks for all of them.
 */
export async function listPersonIds(db: SchoolsDb, personId: string): Promise<string[]> {
  const joined = await db.query.schoolPeople.findMany({
    columns: { id: true },
    where: { mergedIntoId: personId },
  });

  return [personId, ...joined.map(({ id }) => id)];
}

/** The same from any of their records: one that was joined to another finds that one, and all of its own. */
export async function listWholePerson(db: SchoolsDb, personId: string): Promise<string[]> {
  const person = await db.query.schoolPeople.findFirst({
    columns: { mergedIntoId: true },
    where: { id: personId },
  });

  return listPersonIds(db, person?.mergedIntoId ?? personId);
}
