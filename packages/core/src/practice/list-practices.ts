import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../teams/access/define-teams-capability";
import { notThere } from "../teams/access/teams-answer";
import { runPageSchema, runResultSchema } from "./practice-run";

const personSchema = z.object({ about: z.string(), name: z.string(), relation: z.string() });

/** What's on somebody's Practice page: what they were given first, then what's open to everybody. */
export const listMyPractices = defineOwnRead({
  input: z.strictObject({}),
  name: "listMyPractices",
  output: z.object({
    /** With both off, only a colleague is left. */
    canChat: z.boolean(),
    given: z.array(
      z.object({
        dueOn: z.date().nullable(),
        givenBy: z.string().nullable(),
        person: personSchema,
        situationId: uuidSchema(),
        title: z.string(),
        workId: uuidSchema(),
      }),
    ),
    /** Their own, newest first. Nobody at the company can tell they exist. */
    mine: z.array(z.object({ runId: uuidSchema(), title: z.string() })),
    open: z.array(z.object({ id: uuidSchema(), isDone: z.boolean(), title: z.string() })),
  }),
  run: async ({ db }) => {
    const [company, situations, works, runs] = await Promise.all([
      db.teamsCompany.findFirst(),
      db.teamsSituation.findMany({ orderBy: [{ title: "asc" }], where: { state: "ready" } }),
      db.teamsWork.findMany({
        orderBy: [{ dueOn: "asc" }],
        where: { doneOn: null, kind: "situation", practicedOn: null },
      }),
      db.practiceRun.findMany({ orderBy: [{ createdAt: "desc" }] }),
    ]);

    const done = new Set(
      runs
        .filter(({ result }) => runResultSchema.parse(result ?? {}).counts)
        .map(({ situationId }) => situationId),
    );

    const byId = new Map(situations.map((situation) => [situation.id, situation]));

    const assignments = await db.teamsAssignment.findMany({
      where: { id: { in: works.map(({ assignmentId }) => assignmentId) } },
    });

    const names = await db.names.findMany({
      where: { id: { in: assignments.flatMap(({ givenById }) => givenById ?? []) } },
    });

    const givenBy = (assignmentId: string) => {
      const giver = assignments.find(({ id }) => id === assignmentId)?.givenById;
      return names.find(({ id }) => id === giver)?.name ?? null;
    };

    const given = works.flatMap(({ assignmentId, dueOn, id: workId, situationId }) => {
      const situation = situationId ? byId.get(situationId) : undefined;

      return situation
        ? [
            {
              dueOn,
              givenBy: givenBy(assignmentId),
              person: practicePageSchema.parse(situation.page).person,
              situationId: situation.id,
              title: situation.title,
              workId,
            },
          ]
        : [];
    });

    const givenIds = new Set(given.map(({ situationId }) => situationId));

    const mine = runs.flatMap(({ copiedFromId, id, page, situationId }) => {
      const own = situationId || copiedFromId ? undefined : runPageSchema.safeParse(page).data;
      return own ? [{ runId: id, title: own.scene.title }] : [];
    });

    return {
      canChat: company?.chatsOn ?? false,
      given,
      mine,
      open: situations
        .filter(({ id }) => !givenIds.has(id))
        .map(({ id, title }) => ({ id, isDone: done.has(id), title })),
    };
  },
});

/** The page before a practice: everything a good answer needs, and nothing of what the other person hides. */
export const seeSituation = defineOwnRead({
  input: z.strictObject({ situationId: uuidSchema() }),
  name: "seeSituation",
  output: z.object({
    canChat: z.boolean(),
    goals: z.array(z.string()),
    offer: z.string(),
    person: personSchema,
    story: z.string(),
    title: z.string(),
  }),
  run: async ({ db }, { situationId }) => {
    const [company, situation] = await Promise.all([
      db.teamsCompany.findFirst(),
      db.teamsSituation.findFirst({ where: { id: situationId, state: "ready" } }),
    ]);

    if (!situation) {
      return notThere();
    }

    const { goals, offer, person, story, title } = practicePageSchema.parse(situation.page);
    return { canChat: company?.chatsOn ?? false, goals, offer, person, story, title };
  },
});
