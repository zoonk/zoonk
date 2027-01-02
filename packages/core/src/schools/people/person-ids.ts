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

/** The same for many at once: each record, and whose it is now. */
export async function listRecords(
  db: SchoolsDb,
  personIds: readonly string[],
): Promise<{ id: string; personId: string }[]> {
  const joined = await db.query.schoolPeople.findMany({
    columns: { id: true, mergedIntoId: true },
    where: { mergedIntoId: { in: [...personIds] } },
  });

  return [
    ...personIds.map((id) => ({ id, personId: id })),
    ...joined.flatMap(({ id, mergedIntoId: personId }) => (personId ? [{ id, personId }] : [])),
  ];
}

/** For a read that says who answered: every record of these students, and each row as of whoever it is now. */
export async function readOwners(db: SchoolsDb, personIds: readonly string[]) {
  const records = await listRecords(db, personIds);
  const ownerOf = new Map(records.map(({ id, personId }) => [id, personId]));

  return {
    ids: records.map(({ id }) => id),
    toOwner: <Row extends { personId: string }>(row: Row): Row => ({
      ...row,
      personId: ownerOf.get(row.personId) ?? row.personId,
    }),
  };
}

/** The same from any of their records: one that was joined to another finds that one, and all of its own. */
export async function listWholePerson(db: SchoolsDb, personId: string): Promise<string[]> {
  const person = await db.query.schoolPeople.findFirst({
    columns: { mergedIntoId: true },
    where: { id: personId },
  });

  return listPersonIds(db, person?.mergedIntoId ?? personId);
}
