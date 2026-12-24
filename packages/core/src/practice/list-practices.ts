import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getProvidersFor } from "../live-calls/_utils/live-call-providers";
import { defineOwnRead } from "../teams/access/define-teams-capability";
import { type OwnDb } from "../teams/access/own-db";
import { notThere } from "../teams/access/teams-answer";
import { readWhoAsked } from "./asked-to-show";
import { countTimes, pickNextScene } from "./next-scene";
import { runPageSchema, runResultSchema } from "./practice-run";

const personSchema = z.object({ about: z.string(), name: z.string(), relation: z.string() });

/** The situations somebody can practice: what they were given and didn't do, then the others, by title. */
export async function readReadySituations(db: OwnDb) {
  const [situations, works] = await Promise.all([
    db.teamsSituation.findMany({
      orderBy: [{ title: "asc" }, { id: "asc" }],
      where: { state: "ready" },
    }),
    db.teamsWork.findMany({
      orderBy: [{ dueOn: "asc" }, { id: "asc" }],
      where: { doneOn: null, kind: "situation", practicedOn: null },
    }),
  ]);

  const byId = new Map(situations.map((situation) => [situation.id, situation]));

  const given = works.flatMap((work) => {
    const situation = work.situationId ? byId.get(work.situationId) : undefined;
    return situation ? [{ situation, work }] : [];
  });

  const givenIds = new Set(given.map(({ situation }) => situation.id));
  return { given, others: situations.filter(({ id }) => !givenIds.has(id)) };
}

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
    const [company, ready, runs] = await Promise.all([
      db.teamsCompany.findFirst(),
      readReadySituations(db),
      db.practiceRun.findMany({ orderBy: [{ createdAt: "desc" }] }),
    ]);

    const done = new Set(
      runs
        .filter(({ result }) => runResultSchema.parse(result ?? {}).counts)
        .map(({ situationId }) => situationId),
    );

    const assignments = await db.teamsAssignment.findMany({
      where: { id: { in: ready.given.map(({ work }) => work.assignmentId) } },
    });

    const names = await db.names.findMany({
      where: { id: { in: assignments.flatMap(({ givenById }) => givenById ?? []) } },
    });

    const givenBy = (assignmentId: string) => {
      const giver = assignments.find(({ id }) => id === assignmentId)?.givenById;
      return names.find(({ id }) => id === giver)?.name ?? null;
    };

    const given = ready.given.map(({ situation, work }) => ({
      dueOn: work.dueOn,
      givenBy: givenBy(work.assignmentId),
      person: pickNextScene({
        language: situation.language,
        page: practicePageSchema.parse(situation.page),
        timesBefore: runs.filter((run) => run.situationId === situation.id && !run.copiedFromId)
          .length,
      }).person,
      situationId: situation.id,
      title: situation.title,
      workId: work.id,
    }));

    const mine = runs.flatMap(({ copiedFromId, id, page, situationId }) => {
      const own = situationId || copiedFromId ? undefined : runPageSchema.safeParse(page).data;
      return own && !own.tryOf ? [{ runId: id, title: own.scene.title }] : [];
    });

    return {
      canChat: company?.chatsOn ?? false,
      given,
      mine,
      open: ready.others.map(({ id, title }) => ({ id, isDone: done.has(id), title })),
    };
  },
});

/** The page before a practice: everything a good answer needs, and nothing of what the other person hides. */
export const seeSituation = defineOwnRead({
  input: z.strictObject({ situationId: uuidSchema(), workId: uuidSchema().nullable() }),
  name: "seeSituation",
  output: z.object({
    /** By phone. Chat stays for whoever would rather write, or can't talk. */
    canCall: z.boolean(),
    canChat: z.boolean(),
    goals: z.array(z.string()),
    offer: z.string(),
    person: personSchema,
    story: z.string(),
    title: z.string(),
    /** Who gave it and asked to be shown one. */
    whoAsked: z.string().nullable(),
    /** Who it is with a colleague: the page's own, the same on both phones. */
    withColleague: z.object({ name: z.string(), relation: z.string() }),
  }),
  run: async ({ db }, { situationId, workId }) => {
    const [company, situation, timesBefore, whoAsked] = await Promise.all([
      db.teamsCompany.findFirst(),
      db.teamsSituation.findFirst({ where: { id: situationId, state: "ready" } }),
      countTimes(db, situationId),
      readWhoAsked(db, workId),
    ]);

    if (!situation) {
      return notThere();
    }

    const { language } = situation;
    const page = practicePageSchema.parse(situation.page);
    const { goals, offer, person, story, title } = pickNextScene({ language, page, timesBefore });

    const isCallable = situation.channels.includes("phone") && Boolean(company?.callsOn);

    return {
      canCall: isCallable && getProvidersFor("practice").some((voice) => voice.isAvailable()),
      canChat: company?.chatsOn ?? false,
      goals,
      offer,
      person,
      story,
      title,
      whoAsked,
      withColleague: { name: page.person.name, relation: page.person.relation },
    };
  },
});
