import { asc } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../teams/access/define-teams-capability";
import { readToday } from "../teams/people/_utils/read-today";
import { readStillShared } from "../teams/results/_utils/still-shared";
import { countStates } from "../teams/results/_utils/work-state";
import { hardTopicsSchema } from "./hard-topics";

const hardTopicSchema = hardTopicsSchema.element.extend({ trainingId: uuidSchema().nullable() });

/** How many practiced, each person once. Never who hasn't, how it went or how often. */
export const seeTeamPractice = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeTeamPractice",
  needs: "leads",
  output: z.object({
    /** Only teams of five or more, new on Mondays, the hardest first. */
    hard: z.array(z.object({ group: z.string(), topics: z.array(hardTopicSchema) })),
    situations: z.array(
      z.object({ done: z.int(), given: z.int(), id: uuidSchema(), title: z.string() }),
    ),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }) => {
    const [works, topics, trainings, { today }] = await Promise.all([
      db.query.teamsWorks.findMany({
        where: { kind: "situation", person: { leftOn: { isNull: true } } },
        with: { situation: { columns: { title: true } } },
      }),
      db.query.teamsTopics.findMany({
        orderBy: { week: "desc" },
        where: { groupId: { isNotNull: true }, kind: "hardPractice" },
        with: { group: { columns: { name: true } } },
      }),
      db.query.teamsTrainings.findMany({
        columns: { id: true },
        orderBy: (row) => [asc(row.createdAt), asc(row.id)],
        where: { situationId: { isNotNull: true }, state: "ready" },
        with: { situation: { columns: { title: true } } },
      }),
      readToday(db, now),
    ]);

    const newest = [...Map.groupBy(topics, ({ groupId }) => groupId).values()];

    const isStillShared = await readStillShared(db, {
      groupIds: topics.flatMap(({ groupId }) => groupId ?? []),
      trainingIds: [],
    });

    const findCourse = (title: string) =>
      trainings.find(({ situation }) => situation?.title === title)?.id ?? null;

    const given = Map.groupBy(works, ({ situationId }) => situationId);

    return {
      hard: newest.flatMap(([latest]) =>
        latest?.group && isStillShared(latest, null)
          ? [
              {
                group: latest.group.name,
                topics: hardTopicsSchema
                  .parse(latest.topics)
                  .map((topic) => ({ ...topic, trainingId: findCourse(topic.title) })),
              },
            ]
          : [],
      ),
      situations: [...given].flatMap(([id, ofIt]) => {
        const { done, people } = countStates(
          ofIt.map((work) => ({ ...work, doneOn: work.practicedOn })),
        );

        return id ? [{ done, given: people, id, title: ofIt[0]?.situation?.title ?? "" }] : [];
      }),
      today,
    };
  },
  tool: true,
});
