import { type PersonNote } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { getFullName } from "../day/shown-name";

/** Who wrote each of these notes, by their id. */
export async function nameWriters(
  db: SchoolsDb,
  notes: readonly Pick<PersonNote, "writtenById">[],
): Promise<Map<string, string>> {
  const writers = await db.query.schoolPeople.findMany({
    where: { id: { in: notes.flatMap(({ writtenById }) => writtenById ?? []) } },
  });

  return new Map(writers.map((writer) => [writer.id, getFullName(writer)]));
}
