import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { asc, db, desc } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../library/icons/lesson-icon-contract";
import { getProvidersFor } from "../live-calls/_utils/live-call-providers";
import { defineOwnRead } from "../teams/access/define-teams-capability";
import { type OwnDb } from "../teams/access/own-db";
import { notThere } from "../teams/access/teams-answer";
import { findGiven, getGivenId, listLeft, outlineCourses } from "../teams/lessons/given";
import { readPictures } from "../teams/pictures/read-pictures";
import { findUnspoken } from "./_utils/find-unspoken";
import { readWhoAsked } from "./asked-to-show";
import { countTimes, pickNextScene } from "./next-scene";
import { runPageSchema, runResultSchema } from "./practice-run";

const personSchema = z.object({ about: z.string(), name: z.string(), relation: z.string() });

export async function readReadySituations(client: OwnDb) {
  const [situations, works] = await Promise.all([
    client.query.teamsSituations.findMany({
      orderBy: (row) => [asc(row.title), asc(row.id)],
      where: { state: "ready" },
    }),
    client.query.teamsWorks.findMany({
      orderBy: (row) => [asc(row.dueOn), asc(row.id)],
      where: { doneOn: { isNull: true }, kind: "situation", practicedOn: { isNull: true } },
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

export const listMyPractices = defineOwnRead({
  input: z.strictObject({}),
  name: "listMyPractices",
  output: z.object({
    canChat: z.boolean(),
    given: z.array(
      z.object({
        dueOn: z.date().nullable(),
        givenBy: z.string().nullable(),
        person: personSchema,
        picture: lessonIconSchema.nullable(),
        situationId: uuidSchema(),
        title: z.string(),
        workId: uuidSchema(),
      }),
    ),
    /** Their own, newest first. Nobody at the company can tell they exist. */
    mine: z.array(z.object({ runId: uuidSchema(), title: z.string() })),
    open: z.array(
      z.object({
        id: uuidSchema(),
        isDone: z.boolean(),
        picture: lessonIconSchema.nullable(),
        title: z.string(),
      }),
    ),
  }),
  run: async ({ db: client }) => {
    const [company, ready, runs, unspoken] = await Promise.all([
      client.query.teamsCompanies.findFirst(),
      readReadySituations(client),
      client.query.practiceRuns.findMany({ orderBy: (row) => [desc(row.createdAt), desc(row.id)] }),
      findUnspoken({ db: client, tx: db }),
    ]);

    const done = new Set(
      runs
        .filter(({ result }) => runResultSchema.parse(result ?? {}).counts)
        .map(({ situationId }) => situationId),
    );

    const assignments = await client.query.teamsAssignments.findMany({
      where: { id: { in: ready.given.map(({ work }) => work.assignmentId) } },
    });

    const names = await client.names.findMany({
      where: { id: { in: assignments.flatMap(({ givenById }) => givenById ?? []) } },
    });

    const givenBy = (assignmentId: string) => {
      const giver = assignments.find(({ id }) => id === assignmentId)?.givenById;
      return names.find(({ id }) => id === giver)?.name ?? null;
    };

    const pictureOf = await readPictures([
      ...ready.given.map(({ situation }) => situation),
      ...ready.others,
    ]);

    const given = ready.given.map(({ situation, work }) => ({
      dueOn: work.dueOn,
      givenBy: givenBy(work.assignmentId),
      person: pickNextScene({
        language: situation.language,
        page: practicePageSchema.parse(situation.page),
        timesBefore: runs.filter(
          (run) => run.situationId === situation.id && !run.copiedFromId && run.id !== unspoken?.id,
        ).length,
      }).person,
      picture: pictureOf(situation),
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
      open: ready.others.map((situation) => ({
        id: situation.id,
        isDone: done.has(situation.id),
        picture: pictureOf(situation),
        title: situation.title,
      })),
    };
  },
});

/** Everything a good answer needs, and nothing of what the other person hides. */
async function readItsCourse(
  scope: Parameters<typeof outlineCourses>[0],
  workId: string,
): Promise<{ givenId: string; lessonsLeft: number; title: string } | null> {
  const given = await findGiven(scope.db, workId);
  const [course] = given ? await outlineCourses(scope, [given]) : [];

  return course
    ? { givenId: getGivenId(course), lessonsLeft: listLeft(course).length, title: course.title }
    : null;
}

export const seeSituation = defineOwnRead({
  input: z.strictObject({ situationId: uuidSchema(), workId: uuidSchema().nullable() }),
  name: "seeSituation",
  output: z.object({
    canCall: z.boolean(),
    canChat: z.boolean(),
    /** The course it's a part of, which goes on with these lessons. Null for a practice given on its own. */
    course: z.object({ givenId: uuidSchema(), lessonsLeft: z.int(), title: z.string() }).nullable(),
    goals: z.array(z.string()),
    offer: z.string(),
    person: personSchema,
    picture: lessonIconSchema.nullable(),
    story: z.string(),
    title: z.string(),
    whoAsked: z.string().nullable(),
    withColleague: z.object({ name: z.string(), relation: z.string() }),
  }),
  run: async ({ actor: { organizationId }, db: client }, { situationId, workId }) => {
    const [company, situation, timesBefore, whoAsked, course] = await Promise.all([
      client.query.teamsCompanies.findFirst(),
      client.query.teamsSituations.findFirst({ where: { id: situationId, state: "ready" } }),
      countTimes({ db: client, tx: db }, { situationId }),
      readWhoAsked(client, workId),
      workId ? readItsCourse({ client: db, db: client, organizationId }, workId) : null,
    ]);

    if (!situation) {
      return notThere();
    }

    const { language } = situation;
    const pictureOf = await readPictures([situation]);
    const page = practicePageSchema.parse(situation.page);
    const { goals, offer, person, story, title } = pickNextScene({ language, page, timesBefore });

    const isCallable = situation.channels.includes("phone") && Boolean(company?.callsOn);

    return {
      canCall: isCallable && getProvidersFor("practice").some((voice) => voice.isAvailable()),
      canChat: company?.chatsOn ?? false,
      course,
      goals,
      offer,
      person,
      picture: pictureOf(situation),
      story,
      title,
      whoAsked,
      withColleague: { name: page.person.name, relation: page.person.relation },
    };
  },
});
