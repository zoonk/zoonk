import "server-only";
import { type TeamsWork, prisma } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { type GivenTo } from "../giving/_utils/give-contract";
import { reachedWhere } from "../giving/_utils/reach-people";
import { findFeedback } from "../notes/find-notes";
import { hereOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { daysBetween } from "../work/_utils/days";
import { signatureSchema } from "../work/work-facts";
import { readTopics } from "./_utils/read-topics";
import { countStates, toState, workStateSchema } from "./_utils/work-state";
import { maySayStillRight } from "./say-still-right";

const PAGE_SIZE = 50;

const signedSchema = z.object({ on: z.date(), version: z.date() });

/** The company's words somebody signed last, of the times they took it. */
function signedOf(works: readonly Pick<TeamsWork, "signature">[]) {
  const signed = works.map(({ signature }) => signatureSchema.safeParse(signature).data?.policy);
  return signed.find((policy) => policy !== undefined);
}

const HERE = { person: { leftOn: null } };

const GOING_MINUTES = 15;

/** Whether a big group is still getting it, a lot at a time, from what somebody gave a moment ago. */
async function isStillGoing(
  db: PeopleDb,
  { now, trainingId }: { now: Date; trainingId: string },
): Promise<boolean> {
  const given = await db.teamsAssignment.findMany({
    include: { targets: true },
    where: {
      createdAt: { gt: new Date(now.getTime() - GOING_MINUTES * MS_PER_MINUTE) },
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
      editions: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        where: { readyAt: { not: null } },
      },
      keeper: { select: { id: true, name: true } },
    },
    where: { id: trainingId },
  });

  return training ?? notThere();
}

/** The last change whoever took it was told of. */
function findNews(db: PeopleDb, trainingId: string) {
  return db.teamsAssignment.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    where: { kind: "news", stoppedAt: null, trainingId },
  });
}

/** Who knows what changed, and how many days it took until everybody did. Null when nobody was told. */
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

/** How a course goes for the people this person reaches: done, started, not yet, and what's hard for them all. */
export const seeProgress = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "seeProgress",
  needs: "leads",
  output: z.object({
    /** Somebody can teach it whole in a room. What a law asks of its own says so on its page in Required. */
    canTeach: z.boolean(),
    done: z.int(),
    /** The nearest day somebody still has. */
    dueOn: z.date().nullable(),
    /** The hardest first. Empty for fewer than five people. */
    hard: z.array(z.string()),
    /** Whether it helped, for five people or more. */
    helped: z.enum(["nearly", "notYet", "yes"]).nullable(),
    /** Given a moment ago to more people than one write holds, and still reaching some. */
    isGoing: z.boolean(),
    /** Who keeps it right, and whether this person can say it still is, once the day to ask came. */
    keeper: z.object({ canSay: z.boolean(), id: uuidSchema(), name: z.string() }).nullable(),
    /** What it's ready in, its first language first. */
    languages: z.array(z.string()),
    /** What changed last, who was told and how many know. `days` is what it took once everybody does. */
    news: z
      .object({ days: z.int().nullable(), done: z.int(), people: z.int(), words: z.string() })
      .nullable(),
    notYet: z.int(),
    people: z.int(),
    /** What people wrote when it ended, for whoever keeps it right and whoever runs the company. */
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
      // Nobody teaches a document people only sign.
      canTeach:
        training.state === "ready" &&
        training.cardId === null &&
        (training.editions.length > 0 || training.policyHash === null),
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
      news,
      said: await findFeedback(prisma, { actor, keeperId: training.keeperId, now, trainingId }),
      title: training.title,
      today,
      trainingId,
    };
  },
  tool: true,
});

/** Who is where in it, by name, a page at a time. */
export const listProgress = defineTeamsRead({
  input: z.strictObject({
    /** Who took it, or who knows what changed last. */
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
        /** The day they signed, and the day the company put those words there. */
        signed: signedSchema.nullable(),
        state: workStateSchema,
      }),
    ),
    title: z.string(),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }, { about, after, state, trainingId }) => {
    const [training, { today }, news] = await Promise.all([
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

    const savedAt = new Map(texts.map(({ createdAt, hash }) => [hash, createdAt]));

    return {
      next: found.length > PAGE_SIZE ? (people.at(-1)?.id ?? null) : null,
      people: people.map(({ id, name, works }) => {
        const open = works.find(({ doneOn }) => !doneOn);
        const shown = open ?? works[0];
        const signed = signedOf(works);
        const version = signed && savedAt.get(signed.textHash);

        return {
          doneOn: shown?.doneOn ?? null,
          dueOn: shown?.dueOn ?? null,
          id,
          name,
          passed: shown?.result ?? null,
          signed: signed && version ? { on: new Date(signed.at), version } : null,
          state: toState(works),
        };
      }),
      title: training.title,
      today,
    };
  },
  tool: false,
});
