import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";

/** Every course and conversation somebody said yes to, for a sheet opened from a person or a team. */
export const listGiveable = defineTeamsRead({
  input: z.strictObject({}),
  name: "listGiveable",
  needs: "leads",
  output: z.object({
    situations: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    trainings: z.array(z.object({ id: uuidSchema(), isRequired: z.boolean(), title: z.string() })),
  }),
  reach: "company",
  run: async ({ db }) => {
    const ready = {
      orderBy: [{ title: "asc" as const }, { id: "asc" as const }],
      where: { state: "ready" as const },
    };

    const [trainings, situations] = await Promise.all([
      db.teamsTraining.findMany({ ...ready, select: { cardId: true, id: true, title: true } }),
      db.teamsSituation.findMany({ ...ready, select: { id: true, title: true } }),
    ]);

    return {
      situations,
      trainings: trainings.map(({ cardId, id, title }) => ({
        id,
        isRequired: cardId !== null,
        title,
      })),
    };
  },
  tool: false,
});
