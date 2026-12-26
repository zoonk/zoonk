import { asc } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { normalizeString } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../../access/company-db";

const daySchema = z.iso.date();

export const addedRecordsSchema = z.object({
  id: z.string(),
  records: z.array(
    z.object({
      doneOn: daySchema,
      id: uuidSchema(),
      name: z.string(),
      validUntil: daySchema.nullable(),
    }),
  ),
  title: z.string(),
});

/** What came of a list, as it stands now: under each training it counts for, or the name it's kept by. */
export async function readAddedRecords(
  db: PeopleDb,
  listId: string,
): Promise<z.output<typeof addedRecordsSchema>[]> {
  const proofs = await db.query.teamsProofs.findMany({
    orderBy: (row) => [asc(row.personName), asc(row.personId), asc(row.id)],
    where: { correctedBy: false, importId: listId },
  });

  const trainings = await db.query.teamsTrainings.findMany({
    columns: { id: true, title: true },
    where: { id: { in: proofs.flatMap(({ trainingId }) => trainingId ?? []) } },
  });

  const titleOf = new Map(trainings.map(({ id, title }) => [id, title]));

  const groups = Map.groupBy(
    proofs,
    ({ title, trainingId }) => trainingId ?? normalizeString(title),
  );

  return [...groups]
    .map(([id, some]) => ({
      id,
      records: some.map((proof) => ({
        doneOn: toIsoDay(proof.doneOn),
        id: proof.id,
        name: proof.personName,
        validUntil: proof.validUntil && toIsoDay(proof.validUntil),
      })),
      title: titleOf.get(id) ?? some[0]?.title ?? "",
    }))
    .toSorted((a, b) => a.title.localeCompare(b.title));
}
