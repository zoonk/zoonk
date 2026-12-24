import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../teams/access/define-teams-capability";
import { readToday } from "../teams/results/_utils/read-today";
import { hardTopicsSchema } from "./hard-topics";

/**
 * For a lead: how many of the people they reach have practiced each thing they were given. Never who hasn't, how
 * it went or how often.
 */
export const seeTeamPractice = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeTeamPractice",
  needs: "leads",
  output: z.object({
    /** What's hard for each team of five or more, new on Mondays, the hardest first. */
    hard: z.array(z.object({ group: z.string(), topics: hardTopicsSchema })),
    situations: z.array(
      z.object({ done: z.int(), given: z.int(), id: uuidSchema(), title: z.string() }),
    ),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }) => {
    const [works, topics, today] = await Promise.all([
      db.teamsWork.findMany({
        include: { situation: { select: { title: true } } },
        where: { kind: "situation" },
      }),
      db.teamsTopics.findMany({
        include: { group: { select: { name: true } } },
        orderBy: { week: "desc" },
        where: { groupId: { not: null }, kind: "hardPractice" },
      }),
      readToday(db, now),
    ]);

    const newest = [...Map.groupBy(topics, ({ groupId }) => groupId).values()];

    const given = Map.groupBy(works, ({ situationId }) => situationId);

    return {
      hard: newest.flatMap(([latest]) =>
        latest?.group
          ? [{ group: latest.group.name, topics: hardTopicsSchema.parse(latest.topics) }]
          : [],
      ),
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
      today,
    };
  },
  tool: true,
});
