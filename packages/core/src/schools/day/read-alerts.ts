import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";

/**
 * What everyone with these students must know, by person. Nothing else about their health. What was written on a
 * second record of a student counts for the one it was joined to.
 */
export async function readAlerts({
  db,
  personIds,
}: {
  db: SchoolsDb;
  personIds: string[];
}): Promise<Map<string, string[]>> {
  const notes = await db.query.personNotes.findMany({
    orderBy: { createdAt: "asc" },
    where: {
      OR: [
        { personId: { in: [...personIds] } },
        { person: { mergedIntoId: { in: [...personIds] } } },
      ],
      isAlert: true,
    },
    with: { person: { columns: { mergedIntoId: true } } },
  });

  return new Map(
    [...Map.groupBy(notes, ({ person, personId }) => person.mergedIntoId ?? personId)].map(
      ([personId, own]) => [personId, own.flatMap(({ words }) => (words ? [unseal(words)] : []))],
    ),
  );
}
