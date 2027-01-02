import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";

/** What everyone with these students must know, by person. Nothing else about their health. */
export async function readAlerts({
  db,
  personIds,
}: {
  db: SchoolsDb;
  personIds: string[];
}): Promise<Map<string, string[]>> {
  const notes = await db.query.personNotes.findMany({
    orderBy: { createdAt: "asc" },
    where: { isAlert: true, personId: { in: personIds } },
  });

  return new Map(
    [...Map.groupBy(notes, ({ personId }) => personId)].map(([personId, own]) => [
      personId,
      own.flatMap(({ words }) => (words ? [unseal(words)] : [])),
    ]),
  );
}
