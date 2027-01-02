import "server-only";
import { type SchoolPerson } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";

/** Who somebody is now: the record that was kept, when this one was joined to it. */
export function toKeptId({ id, mergedIntoId }: Pick<SchoolPerson, "id" | "mergedIntoId">): string {
  return mergedIntoId ?? id;
}

/**
 * Everyone this person turned out to be: their own id, and those joined to it since. What's about the person and no class
 * of theirs, such as a note or an adult, stays on the record it was written on, so a read of it asks for all of them. The
 * classes and what was done in them move when two records are joined (`joinPeople`).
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
