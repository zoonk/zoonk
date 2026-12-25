import "server-only";
import { type TeamsWork, prisma } from "@zoonk/db";
import { daysBetween } from "@zoonk/utils/calendar-day";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { type GivenTo } from "../giving/_utils/give-contract";
import { lawGivingSchema, readLawGiving } from "../giving/_utils/law-giving";
import { reachedWhere } from "../giving/_utils/reach-people";
import { findFeedback } from "../notes/find-notes";
import { hereOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { takesClass } from "../required/_utils/takes-class";
import { EDITIONS_IN_ORDER } from "../trainings/in-order";
import { signatureSchema } from "../work/work-facts";
import { readTopics } from "./_utils/read-topics";
import { countStates, toState, workStateSchema } from "./_utils/work-state";
import { maySayStillRight } from "./say-still-right";

const PAGE_SIZE = 50;

const signedSchema = z.object({ on: z.date(), version: z.date() });

function signedOf(works: readonly Pick<TeamsWork, "signature">[]) {
  const signed = works.map(({ signature }) => signatureSchema.safeParse(signature).data?.policy);
  return signed.find((policy) => policy !== undefined);
}

const HERE = { person: { leftOn: null } };

const GOING_MINUTES = 15;

async function isStillGoing(
  db: PeopleDb,
  { now, trainingId }: { now: Date; trainingId: string },
): Promise<boolean> {
  const given = await db.teamsAssignment.findMany({
    include: { targets: true },
    where: {
      createdAt: { gt: new Date(now.getTime() - GOING_MINUTES * MS_PER_MINUTE) },
      // A first month never reaches whoever was there already.
      pathId: null,
      stoppedAt: null,
      trainingId,
    },
  });

  if (given.length === 0) {
    return false;
  }

  const targets = given.flatMap((assignment) => assignment.targets);

  const to: GivenTo = given.some(({ forEveryone }) => forEveryone)
    ? { kind: "everyone" }
    : {
        groupIds: targets.flatMap(({ groupId }) => groupId ?? []),
        kind: "some",
        personIds: targets.flatMap(({ personId }) => personId ?? []),
      };

  const { today } = await readToday(db, now);

  const without = await db.teamsPerson.count({
    where: {
      ...reachedWhere(to),
      // Both name people by an `OR` of their own.
      AND: [hereOn(today)],
      works: { none: { kind: "training", trainingId } },
    },
  });

  return without > 0;
}

async function findTraining(db: PeopleDb, trainingId: string) {
  const training = await db.teamsTraining.findFirst({
    include: {
      editions: { ...EDITIONS_IN_ORDER, where: { readyAt: { not: null } } },
      keeper: { select: { id: true, name: true } },
    },
    where: { id: trainingId },
  });

  return training ?? notThere();
}

function findNews(db: PeopleDb, trainingId: string) {
  return db.teamsAssignment.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    where: { kind: "news", stoppedAt: null, trainingId },
  });
}

async function readNews(
  db: PeopleDb,
  { timeZone, trainingId }: { timeZone: string; trainingId: string },
) {
  const news = await findNews(db, trainingId);

  const works = news
    ? await db.teamsWork.findMany({
        select: { doneOn: true, personId: true, startedOn: true },
        where: { ...HERE, assignmentId: news.id },
      })
    : [];

  if (!news?.words || works.length === 0) {
    return null;
  }

  const { done, people } = countStates(works);
  const toldOn = getDateInTimeZone({ date: news.createdAt, timeZone });
  const last = new Date(Math.max(...works.map(({ doneOn }) => Number(doneOn))));

  return {
    days: done === people ? Math.max(0, daysBetween(toldOn, last)) : null,
    done,
    people,
    words: news.words,
  };
}

export const seeProgress = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "seeProgress",
  needs: "leads",
  output: z.object({
    canTeach: z.boolean(),
    done: z
      .int()
      .describe(
        "People with nothing of it left to do. One that comes back opens again before the last time stops counting, so list_required can say more are covered",
      ),
    dueOn: z.date().nullable(),
    /** The hardest first. Empty for fewer than five people. */
    hard: z.array(z.string()),
    /** Whether it helped, for five people or more. */
    helped: z.enum(["nearly", "notYet", "yes"]).nullable(),
    isGoing: z.boolean(),
    keeper: z.object({ canSay: z.boolean(), id: uuidSchema(), name: z.string() }).nullable(),
    languages: z.array(z.string()),
    lawGiving: lawGivingSchema,
    news: z
      .object({ days: z.int().nullable(), done: z.int(), people: z.int(), words: z.string() })
      .nullable(),
    notYet: z.int().describe("People who haven't started what they have of it now"),
    people: z.int(),
    /** For whoever keeps it right and whoever runs the company. */
    said: z.array(z.string()),
    started: z.int(),
    title: z.string(),
    today: z.date(),
    trainingId: uuidSchema(),
  }),
  reach: "people",
  run: async ({ actor, db, now }, { trainingId }) => {
    const { timeZone, today } = await readToday(db, now);

    const [training, works, topics, isGoing, news] = await Promise.all([
      findTraining(db, trainingId),
      db.teamsWork.findMany({
        select: { doneOn: true, dueOn: true, personId: true, startedOn: true },
        where: { ...HERE, kind: "training", trainingId },
      }),
      readTopics(db, { actor, trainingId }),
      isStillGoing(db, { now, trainingId }),
      readNews(db, { timeZone, trainingId }),
    ]);

    const days = works.flatMap(({ doneOn, dueOn }) => (!doneOn && dueOn ? dueOn.getTime() : []));

    return {
      ...countStates(works),
      canTeach:
        training.state === "ready" &&
        training.cardId === null &&
        takesClass({ law: null, training }),
      dueOn: days.length > 0 ? new Date(Math.min(...days)) : null,
      hard: topics.hard,
      helped: topics.helped,
      isGoing,
      keeper: actor.seesNames
        ? training.keeper && {
            ...training.keeper,
            canSay:
              training.askKeeperOn !== null &&
              training.askKeeperOn <= today &&
              maySayStillRight(actor, training),
          }
        : null,
      languages: training.editions.map(({ language }) => language),
      lawGiving: await readLawGiving(db, training.cardId),
      news,
      said: await findFeedback(prisma, { actor, keeperId: training.keeperId, now, trainingId }),
      title: training.title,
      today,
      trainingId,
    };
  },
  tool: true,
});

export const listProgress = defineTeamsRead({
  input: z.strictObject({
    about: z.enum(["course", "news"]).default("course"),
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
        signed: signedSchema.nullable(),
        state: workStateSchema,
      }),
    ),
    title: z.string(),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }, { about, after, state, trainingId }) => {
    const [training, { timeZone, today }, news] = await Promise.all([
      findTraining(db, trainingId),
      readToday(db, now),
      about === "news" ? findNews(db, trainingId) : null,
    ]);

    if (about === "news" && !news) {
      return notThere();
    }

    const given = news ? { assignmentId: news.id } : { kind: "training" as const, trainingId };

    const isOpen = { ...given, doneOn: null };

    const where = {
      done: { none: isOpen, some: { ...given, doneOn: { not: null } } },
      notYet: { some: { ...isOpen, startedOn: null } },
      started: { some: { ...isOpen, startedOn: { not: null } } },
    };

    const found = await db.teamsPerson.findMany({
      include: { works: { orderBy: [{ round: "desc" }, { createdAt: "desc" }], where: given } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: PAGE_SIZE + 1,
      where: { leftOn: null, works: state ? where[state] : { some: given } },
      ...(after && { cursor: { id: after }, skip: 1 }),
    });

    const people = found.slice(0, PAGE_SIZE);

    const hashes = people.flatMap(({ works }) => signedOf(works)?.textHash ?? []);

    const texts = await db.teamsText.findMany({
      select: { createdAt: true, hash: true },
      where: { hash: { in: hashes } },
    });

    const savedOn = new Map(
      texts.map(({ createdAt, hash }) => [hash, getDateInTimeZone({ date: createdAt, timeZone })]),
    );

    return {
      next: found.length > PAGE_SIZE ? (people.at(-1)?.id ?? null) : null,
      people: people.map(({ id, name, works }) => {
        const open = works.find(({ doneOn }) => !doneOn);
        const shown = open ?? works[0];
        const signed = signedOf(works);
        const version = signed && savedOn.get(signed.textHash);

        return {
          doneOn: shown?.doneOn ?? null,
          dueOn: shown?.dueOn ?? null,
          id,
          name,
          passed: shown?.result ?? null,
          signed: signed && version ? { on: new Date(signed.on), version } : null,
          state: toState(works),
        };
      }),
      title: training.title,
      today,
    };
  },
  tool: false,
});
