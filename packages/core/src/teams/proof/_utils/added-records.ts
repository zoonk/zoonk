import { asc } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type PeopleDb } from "../../access/company-db";
import { proofRecordSchema, toProofRecord } from "./proof-record";

export const addedRecordsSchema = z.object({
  id: z.string(),
  records: z.array(proofRecordSchema),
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
      records: some.map((proof) => toProofRecord(proof)),
      title: titleOf.get(id) ?? some[0]?.title ?? "",
    }))
    .toSorted((a, b) => a.title.localeCompare(b.title));
}
