import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { readTopics } from "./_utils/read-topics";
import { countStates, toState, workStateSchema } from "./_utils/work-state";

const PAGE_SIZE = 50;

export const HERE = { person: { leftOn: null } };

async function findTraining(db: PeopleDb, trainingId: string) {
  return (await db.teamsTraining.findFirst({ where: { id: trainingId } })) ?? notThere();
}

/** How a course goes for the people this person reaches: done, started, not yet, and what's hard for them all. */
export const seeProgress = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "seeProgress",
  needs: "leads",
  output: z.object({
    done: z.int(),
    /** The nearest day somebody still has. */
    dueOn: z.date().nullable(),
    /** The hardest first. Empty for fewer than five people. */
    hard: z.array(z.string()),
    /** Whether it helped, for five people or more. */
    helped: z.enum(["nearly", "notYet", "yes"]).nullable(),
    notYet: z.int(),
    people: z.int(),
    started: z.int(),
    title: z.string(),
    trainingId: uuidSchema(),
  }),
  reach: "people",
  run: async ({ actor, db }, { trainingId }) => {
    const [training, works, topics] = await Promise.all([
      findTraining(db, trainingId),
      db.teamsWork.findMany({
        select: { doneOn: true, dueOn: true, personId: true, startedOn: true },
        where: { ...HERE, kind: "training", trainingId },
      }),
      readTopics(db, { actor, trainingId }),
    ]);

    const days = works.flatMap(({ doneOn, dueOn }) => (!doneOn && dueOn ? dueOn.getTime() : []));

    return {
      ...countStates(works),
      dueOn: days.length > 0 ? new Date(Math.min(...days)) : null,
      hard: topics.hard,
      helped: topics.helped,
      title: training.title,
      trainingId,
    };
  },
  tool: true,
});

/** Who is where in it, by name, a page at a time. */
export const listProgress = defineTeamsRead({
  input: z.strictObject({
    after: uuidSchema().optional(),
    state: workStateSchema.optional(),
    trainingId: uuidSchema(),
  }),
  name: "listProgress",
  needs: "leads",
  output: z.object({
    next: uuidSchema().nullable(),
    people: z.array(
      z.object({
        doneOn: z.date().nullable(),
        dueOn: z.date().nullable(),
        id: uuidSchema(),
        name: z.string(),
        passed: z.enum(["notYet", "passed"]).nullable(),
        state: workStateSchema,
      }),
    ),
    title: z.string(),
  }),
  reach: "people",
  run: async ({ db }, { after, state, trainingId }) => {
    const training = await findTraining(db, trainingId);
    const isOpen = { doneOn: null, kind: "training" as const, trainingId };

    const where = {
      done: { none: isOpen, some: { doneOn: { not: null }, trainingId } },
      notYet: { some: { ...isOpen, startedOn: null } },
      started: { some: { ...isOpen, startedOn: { not: null } } },
    };

    const found = await db.teamsPerson.findMany({
      include: {
        works: {
          orderBy: [{ round: "desc" }, { createdAt: "desc" }],
          where: { kind: "training", trainingId },
        },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: PAGE_SIZE + 1,
      where: {
        leftOn: null,
        works: state ? where[state] : { some: { kind: "training", trainingId } },
      },
      ...(after && { cursor: { id: after }, skip: 1 }),
    });

    const people = found.slice(0, PAGE_SIZE);

    return {
      next: found.length > PAGE_SIZE ? (people.at(-1)?.id ?? null) : null,
      people: people.map(({ id, name, works }) => {
        const open = works.find(({ doneOn }) => !doneOn);
        const shown = open ?? works[0];

        return {
          doneOn: shown?.doneOn ?? null,
          dueOn: shown?.dueOn ?? null,
          id,
          name,
          passed: shown?.result ?? null,
          state: toState(works),
        };
      }),
      title: training.title,
    };
  },
  tool: false,
});
