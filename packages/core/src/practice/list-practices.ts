import {
  type PracticeScene,
  practicePageSchema,
  practicePersonSchema,
} from "@zoonk/ai/tasks/practice/practice-page";
import { type TeamsSituation, asc, db, desc } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getProvidersFor } from "../live-calls/_utils/live-call-providers";
import { defineOwnRead } from "../teams/access/define-teams-capability";
import { type OwnDb } from "../teams/access/own-db";
import { notThere } from "../teams/access/teams-answer";
import { readTimeZone } from "../teams/lessons/_utils/read-returns";
import { findGiven, getGivenId, listLeft, outlineCourses } from "../teams/lessons/given";
import { shownPersonSchema } from "../teams/people/person-look-contract";
import { findUnspoken } from "./_utils/find-unspoken";
import { countTimes, pickNextScene } from "./next-scene";
import { runPageSchema, runResultSchema } from "./practice-run";
import { READY_SITUATIONS } from "./ready/ready-situations";

/** Who it's with, how they arrive and the first thing they say, which is all a card needs. */
const metSchema = z.object({
  person: practicePersonSchema,
  says: z.string(),
  starts: practicePageSchema.shape.starts,
});

function toMet({ opening, person, starts }: Pick<PracticeScene, "opening" | "person" | "starts">) {
  return { person, says: opening, starts };
}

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
      metSchema.extend({
        dueOn: z.date().nullable(),
        givenBy: shownPersonSchema.nullable(),
        situationId: uuidSchema(),
        workId: uuidSchema(),
      }),
    ),
    /** Their own, newest first. Nobody at the company can tell they exist. */
    mine: z.array(metSchema.extend({ runId: uuidSchema() })),
    open: z.array(metSchema.extend({ id: uuidSchema(), isDone: z.boolean() })),
    today: z.date(),
  }),
  run: async ({ db: client, now }) => {
    const [company, ready, runs, unspoken, timeZone] = await Promise.all([
      client.query.teamsCompanies.findFirst(),
      readReadySituations(client),
      client.query.practiceRuns.findMany({ orderBy: (row) => [desc(row.createdAt), desc(row.id)] }),
      findUnspoken({ db: client, tx: db }),
      readTimeZone(client),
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

    const lookOf = await client.findLooks(names.map(({ id }) => id));

    const givenBy = (assignmentId: string) => {
      const giverId = assignments.find(({ id }) => id === assignmentId)?.givenById;
      const giver = names.find(({ id }) => id === giverId);
      return giver ? { id: giver.id, look: lookOf(giver.id), name: giver.name } : null;
    };

    // Whoever comes next, so the face on the card is the one that opens.
    const meetNext = ({ id, language, page }: Pick<TeamsSituation, "id" | "language" | "page">) =>
      toMet(
        pickNextScene({
          language,
          page: practicePageSchema.parse(page),
          timesBefore: runs.filter(
            (run) => run.situationId === id && !run.copiedFromId && run.id !== unspoken?.id,
          ).length,
        }),
      );

    const given = ready.given.map(({ situation, work }) => ({
      ...meetNext(situation),
      dueOn: work.dueOn,
      givenBy: givenBy(work.assignmentId),
      situationId: situation.id,
      workId: work.id,
    }));

    const mine = runs.flatMap(({ copiedFromId, id, page, situationId }) => {
      const own = situationId || copiedFromId ? undefined : runPageSchema.safeParse(page).data;
      return own && !own.tryOf ? [{ ...toMet(own.scene), runId: id }] : [];
    });

    return {
      canChat: company?.chatsOn ?? false,
      given,
      mine,
      open: ready.others.map((situation) => ({
        ...meetNext(situation),
        id: situation.id,
        isDone: done.has(situation.id),
      })),
      today: getDateInTimeZone({ date: now, timeZone }),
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
    offer: z.string(),
    person: practicePersonSchema,
    says: z.string(),
    starts: z.enum(["annoyed", "listening"]),
    /** Null when what they say first tells it already. */
    story: z.string().nullable(),
    title: z.string(),
    withColleague: practicePersonSchema,
  }),
  run: async ({ actor: { organizationId }, db: client }, { situationId, workId }) => {
    const [company, situation, timesBefore, course] = await Promise.all([
      client.query.teamsCompanies.findFirst(),
      client.query.teamsSituations.findFirst({ where: { id: situationId, state: "ready" } }),
      countTimes({ db: client, tx: db }, { situationId }),
      workId ? readItsCourse({ client: db, db: client, organizationId }, workId) : null,
    ]);

    if (!situation) {
      return notThere();
    }

    const { language } = situation;
    const page = practicePageSchema.parse(situation.page);
    const scene = pickNextScene({ language, page, timesBefore });
    const ready = READY_SITUATIONS.find(({ id }) => id === situation.readyId);

    const isCallable = situation.channels.includes("phone") && Boolean(company?.callsOn);

    return {
      canCall: isCallable && getProvidersFor("practice").some((voice) => voice.isAvailable()),
      canChat: company?.chatsOn ?? false,
      course,
      offer: scene.offer,
      ...toMet(scene),
      story: ready?.openingTells ? null : scene.story,
      title: scene.title,
      withColleague: page.person,
    };
  },
});
