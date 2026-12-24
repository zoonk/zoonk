import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { isTested } from "./_utils/is-tested";

/** Every course and conversation ready for people to take, for a sheet opened from a person or a team. */
export const listGiveable = defineTeamsRead({
  input: z.strictObject({}),
  name: "listGiveable",
  needs: "leads",
  output: z.object({
    /** First months. */
    paths: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    situations: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    trainings: z.array(z.object({ id: uuidSchema(), isRequired: z.boolean(), title: z.string() })),
  }),
  reach: "company",
  run: async ({ db }) => {
    const ready = {
      orderBy: [{ title: "asc" as const }, { id: "asc" as const }],
      where: { state: "ready" as const },
    };

    const [paths, trainings, situations] = await Promise.all([
      db.teamsPath.findMany({ orderBy: ready.orderBy, select: { id: true, title: true } }),
      db.teamsTraining.findMany({ ...ready, include: { situation: true } }),
      db.teamsSituation.findMany(ready),
    ]);

    return {
      paths,
      situations: situations
        .filter((situation) => isTested(situation))
        .map(({ id, title }) => ({ id, title })),
      trainings: trainings
        .filter(({ situation }) => !situation || isTested(situation))
        .map(({ cardId, id, title }) => ({ id, isRequired: cardId !== null, title })),
    };
  },
  tool: false,
});
