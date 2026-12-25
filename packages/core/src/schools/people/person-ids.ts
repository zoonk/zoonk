import "server-only";
import { type SchoolsDb } from "../access/in-schools";

/**
 * Everyone this person turned out to be: their own id, and those joined to it since. A read of one person's
 * history asks for all of them, and taking the join back is only emptying the link.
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
