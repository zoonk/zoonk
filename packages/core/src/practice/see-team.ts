import { practicePageSchema, practicePersonSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { asc } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../teams/access/define-teams-capability";
import { notThere } from "../teams/access/teams-answer";
import { readToday } from "../teams/people/_utils/read-today";
import { shownPersonSchema } from "../teams/people/person-look-contract";
import { readStillShared } from "../teams/results/_utils/still-shared";
import { countStates, toState } from "../teams/results/_utils/work-state";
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
      z.object({
        done: z.int(),
        given: z.int(),
        id: uuidSchema(),
        person: practicePersonSchema,
        says: z.string(),
        starts: practicePageSchema.shape.starts,
        title: z.string(),
      }),
    ),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }) => {
    const [works, topics, trainings, { today }] = await Promise.all([
      db.query.teamsWorks.findMany({
        where: { kind: "situation", person: { leftOn: { isNull: true } } },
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

    // Once each: a page beside every work would be read as many times as there are people.
    const situations = await db.query.teamsSituations.findMany({
      columns: { id: true, page: true, title: true },
      where: { id: { in: [...given.keys()].flatMap((id) => id ?? []) } },
    });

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

        const situation = situations.find((one) => one.id === id);

        if (!id || !situation) {
          return [];
        }

        const { opening, person, starts } = practicePageSchema.parse(situation.page);
        return [{ done, given: people, id, person, says: opening, starts, title: situation.title }];
      }),
      today,
    };
  },
  tool: true,
});

/** More faces than this are a crowd, so a page shows how many and nobody. */
const MOST_FACES = 30;

/** One practice as whoever leads the people it was given to sees it: who had it, as with a course they gave. */
export const seeWhoPracticed = defineTeamsRead({
  input: z.strictObject({ situationId: uuidSchema() }),
  name: "seeWhoPracticed",
  needs: "leads",
  output: z.object({
    done: z.int(),
    given: z.int(),
    /** Whoever hasn't comes first. None once there are too many. */
    people: z.array(shownPersonSchema.extend({ isDone: z.boolean() })),
    person: practicePersonSchema,
    says: z.string(),
    starts: practicePageSchema.shape.starts,
    title: z.string(),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }, { situationId }) => {
    const [situation, works, { today }] = await Promise.all([
      db.query.teamsSituations.findFirst({ where: { id: situationId, state: "ready" } }),
      db.query.teamsWorks.findMany({
        where: { kind: "situation", person: { leftOn: { isNull: true } }, situationId },
        with: { person: { columns: { name: true } } },
      }),
      readToday(db, now),
    ]);

    if (!situation) {
      return notThere();
    }

    const rounds = works.map((work) => ({ ...work, doneOn: work.practicedOn }));
    const { done, people: given } = countStates(rounds);
    const isShown = given <= MOST_FACES;
    const byPerson = Map.groupBy(isShown ? rounds : [], ({ personId }) => personId);
    const lookOf = await db.findLooks([...byPerson.keys()]);
    const { opening, person, starts } = practicePageSchema.parse(situation.page);

    return {
      done,
      given,
      people: [...byPerson]
        .map(([id, theirs]) => ({
          id,
          isDone: toState(theirs) === "done",
          look: lookOf(id),
          name: theirs[0]?.person.name ?? "",
        }))
        .toSorted(
          (one, other) =>
            Number(one.isDone) - Number(other.isDone) || one.name.localeCompare(other.name),
        ),
      person,
      says: opening,
      starts,
      title: situation.title,
      today,
    };
  },
  tool: false,
});
