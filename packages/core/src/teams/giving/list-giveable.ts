import { asc } from "@zoonk/db";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readPlacedCompany, toRequirementFacts } from "../required/law-facts";
import { getLawGiving, lawGivingSchema } from "./_utils/law-giving";

export const listGiveable = defineTeamsRead({
  input: z.strictObject({}),
  name: "listGiveable",
  needs: "leads",
  output: z.object({
    paths: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    situations: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    trainings: z.array(
      z.object({ id: uuidSchema(), lawGiving: lawGivingSchema, title: z.string() }),
    ),
  }),
  reach: "company",
  run: async ({ db }) => {
    const [company, paths, trainings, situations] = await Promise.all([
      readPlacedCompany(db),
      db.query.teamsPaths.findMany({
        columns: { id: true, title: true },
        orderBy: (row) => [asc(row.title), asc(row.id)],
      }),
      db.query.teamsTrainings.findMany({
        orderBy: (row) => [asc(row.title), asc(row.id)],
        where: { state: "ready" },
        with: { situation: true },
      }),
      db.query.teamsSituations.findMany({
        orderBy: (row) => [asc(row.title), asc(row.id)],
        where: { state: "ready" },
      }),
    ]);

    const facts = toRequirementFacts(company);

    return {
      paths,
      situations: situations.map(({ id, title }) => ({ id, title })),
      trainings: trainings
        .filter(({ situation }) => !situation || situation.state === "ready")
        .map(({ cardId, id, title }) => ({ id, lawGiving: getLawGiving(cardId, facts), title })),
    };
  },
  tool: false,
});
