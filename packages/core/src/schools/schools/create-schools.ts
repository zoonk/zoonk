import "server-only";
import { randomUUID } from "node:crypto";
import { type OfficialSchool, type TransactionClient, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { ROWS_A_WRITE } from "../due/rows-a-write";
import { pickStages } from "../official-schools/official-school";
import { findPlace } from "../places/find-place";

export type NewSchool = Omit<typeof tables.schools.$inferInsert, "id">;

/** A school as its official list has it, with the grades it teaches. */
export function toListedSchool({ id, name, number, place, stages, town }: OfficialSchool) {
  return {
    kind: "school" as const,
    name,
    officialNumber: number,
    officialSchoolId: id,
    place,
    settings: {
      place: { stages: pickStages({ offered: stages, stages: findPlace({ code: place }).stages }) },
    },
    town,
  };
}

/** Practice spaces with nobody in them yet, each with its organization. Answers with their ids, in the same order. */
export async function createSchools(
  tx: TransactionClient,
  schools: readonly NewSchool[],
): Promise<string[]> {
  const rows = schools.map((school) => ({ ...school, id: randomUUID() }));

  for (const some of chunk(rows, ROWS_A_WRITE)) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await tx
      .insert(tables.organizations)
      .values(some.map(({ id, name }) => ({ id, kind: "school", name, slug: `school-${id}` })));

    // oxlint-disable-next-line no-await-in-loop -- As above.
    await tx.insert(tables.schools).values(some);
  }

  return rows.map(({ id }) => id);
}
