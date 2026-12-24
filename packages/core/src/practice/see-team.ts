import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../teams/access/define-teams-capability";

/**
 * For a lead: how many of the people they reach have practiced each thing they were given. Never who hasn't, how
 * it went or how often.
 */
export const seeTeamPractice = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeTeamPractice",
  needs: "leads",
  output: z.object({
    situations: z.array(
      z.object({ done: z.int(), given: z.int(), id: uuidSchema(), title: z.string() }),
    ),
  }),
  reach: "people",
  run: async ({ db }) => {
    const works = await db.teamsWork.findMany({
      include: { situation: { select: { title: true } } },
      where: { kind: "situation" },
    });

    const given = Map.groupBy(works, ({ situationId }) => situationId);

    return {
      situations: [...given].flatMap(([id, ofIt]) =>
        id
          ? [
              {
                done: ofIt.filter(({ practicedOn }) => practicedOn !== null).length,
                given: ofIt.length,
                id,
                title: ofIt[0]?.situation?.title ?? "",
              },
            ]
          : [],
      ),
    };
  },
  tool: true,
});
