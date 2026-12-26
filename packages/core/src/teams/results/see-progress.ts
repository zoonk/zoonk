import "server-only";
import { type Filter, type TeamsWork, db, desc, tables } from "@zoonk/db";
import { daysBetween } from "@zoonk/utils/calendar-day";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { notThere } from "../access/teams-answer";
import { type GivenTo } from "../giving/_utils/give-contract";
import { lawGivingSchema, readLawGiving } from "../giving/_utils/law-giving";
import { reachedWhere } from "../giving/_utils/reach-people";
import { findFeedback } from "../notes/find-notes";
import { BY_NAME, whoIsAfter } from "../people/_utils/after-person";
import { hereOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { readCoverage } from "../required/_utils/coverage";
import { takesClass } from "../required/_utils/takes-class";
import { EDITIONS_IN_ORDER } from "../trainings/in-order";
import { signatureSchema } from "../work/work-facts";
import { readTopics } from "./_utils/read-topics";
import { type WorkState, countStates, toState, workStateSchema } from "./_utils/work-state";
import { maySayStillRight } from "./say-still-right";

const PAGE_SIZE = 50;

const signedSchema = z.object({ on: z.date(), version: z.date() });

function signedOf(works: readonly Pick<TeamsWork, "signature">[]) {
  const signed = works.map(({ signature }) => signatureSchema.safeParse(signature).data?.policy);
  return signed.find((policy) => policy !== undefined);
}

const HERE = { person: { leftOn: { isNull: true } } } satisfies Filter<"teamsWorks">;

const GOING_MINUTES = 15;

async function isStillGoing(
  client: PeopleDb,
  { now, trainingId }: { now: Date; trainingId: string },
): Promise<boolean> {
  const given = await client.query.teamsAssignments.findMany({
    where: {
      createdAt: { gt: new Date(now.getTime() - GOING_MINUTES * MS_PER_MINUTE) },
      pathId: { isNull: true },
      stoppedAt: { isNull: true },
      trainingId,
    },
    with: { targets: true },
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

  const { today } = await readToday(client, now);

  const without = await client.$count(
    tables.teamsPeople,
    matching.teamsPeople({
      ...reachedWhere(to),
      AND: [hereOn(today)],
      NOT: { works: { kind: "training", trainingId } },
    }),
  );

  return without > 0;
}

async function findTraining(client: PeopleDb, trainingId: string) {
  const training = await client.query.teamsTrainings.findFirst({
    where: { id: trainingId },
    with: {
      editions: { ...EDITIONS_IN_ORDER, where: { readyAt: { isNotNull: true } } },
      keeper: { columns: { id: true, name: true } },
    },
  });

  return training ?? notThere();
}

function findNews(client: PeopleDb, trainingId: string) {
  return client.query.teamsAssignments
    .findFirst({
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { kind: "news", stoppedAt: { isNull: true }, trainingId },
    })
    .then((row) => row ?? null);
}

async function readNews(
  client: PeopleDb,
  { timeZone, trainingId }: { timeZone: string; trainingId: string },
) {
  const news = await findNews(client, trainingId);

  const works = news
    ? await client.query.teamsWorks.findMany({
        columns: { doneOn: true, personId: true, startedOn: true },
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
        "People whose record of it is still good, wherever they took it, as in list_required",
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
  run: async ({ actor, db: client, now }, { trainingId }) => {
    const { timeZone, today } = await readToday(client, now);

    const [training, coverage, topics, isGoing, news] = await Promise.all([
      findTraining(client, trainingId),
      readCoverage(client, { today, trainingIds: [trainingId] }),
      readTopics(client, { actor, trainingId }),
      isStillGoing(client, { now, trainingId }),
      readNews(client, { timeZone, trainingId }),
    ]);

    const { all, done, missing } = coverage(trainingId);
    const waiting = missing.filter(({ excused }) => !excused);
    const days = waiting.flatMap(({ dueOn }) => dueOn?.getTime() ?? []);
    const started = waiting.filter(({ hasStarted }) => hasStarted).length;

    return {
      done,
      notYet: waiting.length - started,
      people: all,
      started,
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
      lawGiving: await readLawGiving(client, training.cardId),
      news,
      said: await findFeedback(db, { actor, keeperId: training.keeperId, now, trainingId }),
      title: training.title,
      today,
      trainingId,
    };
  },
  tool: true,
});

/** Where everybody is who's asked for a course, as Required counts them. */
async function readStates(
  client: PeopleDb,
  { today, trainingId }: { today: Date; trainingId: string },
): Promise<ReadonlyMap<string, WorkState>> {
  const coverage = await readCoverage(client, { today, trainingIds: [trainingId] });
  const { coveredIds, missing } = coverage(trainingId);

  return new Map<string, WorkState>([
    ...coveredIds.map((id) => [id, "done"] as const),
    ...missing
      .filter(({ excused }) => !excused)
      .map(({ hasStarted, id }) => [id, hasStarted ? "started" : "notYet"] as const),
  ]);
}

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
  run: async ({ db: client, now }, { about, after, state, trainingId }) => {
    const [training, { timeZone, today }, news] = await Promise.all([
      findTraining(client, trainingId),
      readToday(client, now),
      about === "news" ? findNews(client, trainingId) : null,
    ]);

    if (about === "news" && !news) {
      return notThere();
    }

    const given = news ? { assignmentId: news.id } : { kind: "training" as const, trainingId };

    const stateOf = news ? null : await readStates(client, { today, trainingId });

    const isOpen = { ...given, doneOn: { isNull: true as const } };

    const ofNews: Record<WorkState, Filter<"teamsPeople">> = {
      done: { NOT: { works: isOpen }, works: { ...given, doneOn: { isNotNull: true } } },
      notYet: { works: { ...isOpen, startedOn: { isNull: true } } },
      started: { works: { ...isOpen, startedOn: { isNotNull: true } } },
    };

    const ids = [...(stateOf ?? [])].flatMap(([id, one]) =>
      state === undefined || one === state ? [id] : [],
    );

    const newsWhere = state ? ofNews[state] : { works: given };

    const next = await whoIsAfter(client, after);

    const found = await client.query.teamsPeople.findMany({
      limit: PAGE_SIZE + 1,
      orderBy: BY_NAME,
      where: { AND: [stateOf ? { id: { in: ids } } : newsWhere, next], leftOn: { isNull: true } },
      with: { works: { orderBy: (row) => [desc(row.round), desc(row.createdAt)], where: given } },
    });

    const people = found.slice(0, PAGE_SIZE);

    const lastProofs = await client.$groups(
      tables.teamsProofs,
      { by: ["personId"], max: "doneOn" },
      matching.teamsProofs({
        correctedBy: false,
        personId: { in: people.map(({ id }) => id) },
        trainingId,
      }),
    );

    const provenOn = new Map(lastProofs.map(({ max, personId }) => [personId, max]));

    const hashes = people.flatMap(({ works }) => signedOf(works)?.textHash ?? []);

    const texts = await client.query.teamsTexts.findMany({
      columns: { createdAt: true, hash: true },
      where: { hash: { in: [...hashes] } },
    });

    const savedOn = new Map(
      texts.map(({ createdAt, hash }) => [hash, getDateInTimeZone({ date: createdAt, timeZone })]),
    );

    return {
      next: found.length > PAGE_SIZE ? (people.at(-1)?.id ?? null) : null,
      people: people.map(({ id, name, works }) => {
        const open = works.find(({ doneOn }) => !doneOn);
        const isDone = (stateOf?.get(id) ?? toState(works)) === "done";
        const last = works.find(({ doneOn }) => doneOn);
        const shown = isDone ? last : (open ?? works[0]);
        const signed = signedOf(works);
        const version = signed && savedOn.get(signed.textHash);

        return {
          doneOn: shown?.doneOn ?? (isDone && !news ? (provenOn.get(id) ?? null) : null),
          dueOn: shown?.dueOn ?? null,
          id,
          name,
          passed: shown?.result ?? null,
          signed: signed && version ? { on: new Date(signed.on), version } : null,
          state: stateOf?.get(id) ?? toState(works),
        };
      }),
      title: training.title,
      today,
    };
  },
  tool: false,
});
