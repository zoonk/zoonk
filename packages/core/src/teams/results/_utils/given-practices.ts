import { desc, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";

const MOST_PRACTICES = 3;
const LATEST_GIVEN = 50;

export const givenPracticeSchema = z.object({
  done: z.int().describe("People with nothing of it left to do"),
  people: z.int(),
  situationId: uuidSchema(),
  title: z.string(),
});

type GivenPractice = z.output<typeof givenPracticeSchema>;

/** The last ones somebody gave, and how many of whoever got them had their conversation. Never how it went. */
export async function readGivenPractices(db: PeopleDb): Promise<GivenPractice[]> {
  const given = await db.query.teamsAssignments.findMany({
    columns: { situationId: true },
    limit: LATEST_GIVEN,
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: { kind: "situation", stoppedAt: { isNull: true } },
  });

  const ids = [...new Set(given.flatMap(({ situationId }) => situationId ?? []))].slice(
    0,
    MOST_PRACTICES,
  );

  const situations = await db.query.teamsSituations.findMany({
    columns: { id: true, title: true },
    where: { id: { in: ids } },
  });

  const count = (work: { doneOn?: { isNull: true }; situationId: string }) =>
    db.$count(
      tables.teamsPeople,
      matching.teamsPeople({ leftOn: { isNull: true }, works: { ...work, kind: "situation" } }),
    );

  return Promise.all(
    ids
      .flatMap((id) => situations.find((situation) => situation.id === id) ?? [])
      .map(async ({ id: situationId, title }) => {
        const [people, open] = await Promise.all([
          count({ situationId }),
          count({ doneOn: { isNull: true }, situationId }),
        ]);

        return { done: people - open, people, situationId, title };
      }),
  );
}
