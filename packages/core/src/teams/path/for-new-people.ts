import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  defineOwnChange,
  defineOwnRead,
  defineTeamsChange,
} from "../access/define-teams-capability";
import { type SystemDb, systemDb } from "../access/system-db";
import { type TeamsActor, holdsNeed } from "../access/teams-actor";
import { notThere, refuse } from "../access/teams-answer";
import { readTimeZone } from "../lessons/returns";
import { CLOCK, readClock } from "../messages/owe-message";
import { latest } from "../work/_utils/days";
import { finishWork } from "../work/finish-work";
import { type Who, findPlaces } from "./_utils/find-who";
import { addWorkingDays } from "./_utils/month-days";
import { compareHours } from "./path-parts";

const MOST_ROWS = 200;

/** Asked again so many days of work later, when somebody says "not yet". */
const ASK_AGAIN_IN = 5;

export type ForNewPerson = {
  at: string | null;
  dueOn: Date;
  /** For the days before they start. */
  isBefore: boolean;
  kind: "do" | "meet" | "say";
  personId: string;
  personName: string;
  title: string;
  who: Who;
  workId: string;
};

type OpenRow = ForNewPerson & {
  /** What has to be over before somebody can say it: the practices and the talks before its day. */
  waits: boolean;
};

/** What has no hour goes after what does, as in the month itself. */
function byDayThenHour(a: ForNewPerson, b: ForNewPerson): number {
  return Number(a.dueOn) - Number(b.dueOn) || compareHours(a.at, b.at);
}

/** What each new person's month leaves open for somebody else to do, whoever that is. */
async function readOpenRows(
  db: SystemDb,
  where: NonNullable<Parameters<SystemDb["teamsWork"]["findMany"]>[0]>["where"],
): Promise<OpenRow[]> {
  const works = await db.teamsWork.findMany({
    include: {
      assignment: { select: { checkerId: true, pathId: true, words: true } },
      person: { select: { id: true, name: true } },
    },
    orderBy: [{ dueOn: "asc" }, { id: "asc" }],
    take: MOST_ROWS,
    where: {
      AND: [where ?? {}],
      assignment: { pathId: { not: null } },
      doneOn: null,
      kind: { in: ["meeting", "task"] },
      person: { leftOn: null },
    },
  });

  const places = await findPlaces(db, works);

  const rows = works.flatMap(({ assignment, dueOn, id: workId, person }) => {
    const { given, who } = places.get(workId) ?? {};
    const thing = given?.row.thing;

    return dueOn && who && thing && "who" in thing
      ? [
          {
            at: thing.at,
            dueOn,
            isBefore: thing.day === 0,
            kind: thing.kind,
            personId: person.id,
            personName: person.name,
            title: assignment.words ?? "",
            who,
            workId,
          },
        ]
      : [];
  });

  const said = rows.filter(({ kind }) => kind === "say");

  const before =
    said.length > 0
      ? await db.teamsWork.findMany({
          select: { dueOn: true, personId: true },
          where: {
            assignment: { pathId: { not: null } },
            doneOn: null,
            kind: { in: ["meeting", "situation"] },
            personId: { in: said.map(({ personId }) => personId) },
          },
        })
      : [];

  return rows
    .toSorted(byDayThenHour)
    .map((row) => ({
      ...row,
      waits:
        row.kind === "say" &&
        before.some(
          ({ dueOn, personId }) =>
            personId === row.personId && dueOn !== null && dueOn <= row.dueOn,
        ),
    }));
}

/** What's somebody's own part of new people's months, from the day it's for. */
export async function listForNewPeople(
  db: SystemDb,
  { personId, runs, today }: { personId: string; runs: boolean; today: Date },
): Promise<ForNewPerson[]> {
  const leads = { leads: true, personId };

  // Whoever runs the company leads whoever has nobody, which the rows' own rule settles.
  const rows = await readOpenRows(db, {
    personId: { not: personId },
    ...(!runs && {
      OR: [
        { assignment: { checkerId: personId } },
        { person: { buddyId: personId } },
        { person: { groups: { some: { group: { people: { some: leads } } } } } },
      ],
    }),
  });

  return rows.filter(
    ({ dueOn, isBefore, waits, who }) =>
      who.id === personId && !waits && (isBefore || dueOn <= today),
  );
}

const rowSchema = z.object({
  at: z.string().nullable(),
  dueOn: z.date(),
  isBefore: z.boolean(),
  kind: z.enum(["do", "meet", "say"]),
  /** Whether whoever asks leads them, and may open their month. */
  leads: z.boolean(),
  personId: uuidSchema(),
  personName: z.string(),
  title: z.string(),
  workId: uuidSchema(),
});

async function findLed(
  db: SystemDb,
  { actor: { leads, role }, personIds }: { actor: TeamsActor; personIds: readonly string[] },
): Promise<Set<string>> {
  if (holdsNeed({ leads: [], role }, "runs")) {
    return new Set(personIds);
  }

  const led = await db.teamsGroupPerson.findMany({
    where: { groupId: { in: [...leads] }, personId: { in: [...personIds] } },
  });

  return new Set(led.map(({ personId }) => personId));
}

/** What new people need from whoever asks today: something to make ready, somebody to meet, a yes to give. */
export const seeNewPeopleToMe = defineOwnRead({
  input: z.strictObject({}),
  name: "seeNewPeopleToMe",
  output: z.object({ rows: z.array(rowSchema), today: z.date() }),
  run: async ({ actor, db, now }) => {
    const { organizationId, personId } = actor;
    const today = getDateInTimeZone({ date: now, timeZone: await readTimeZone(db) });
    const runs = holdsNeed({ leads: [], role: actor.role }, "runs");
    const system = systemDb(prisma, organizationId);
    const rows = await listForNewPeople(system, { personId, runs, today });

    const led = await findLed(system, { actor, personIds: rows.map((row) => row.personId) });

    return {
      rows: rows.map(({ who: _who, ...row }) => ({ ...row, leads: led.has(row.personId) })),
      today,
    };
  },
});

const answerSchema = z.enum(["notYet", "yes"]);

/** "Not yet" is kept nowhere: the question comes back a week later. */
async function answerRow(
  tx: TransactionClient,
  {
    answer,
    by: confirmedById,
    now,
    organizationId,
    row: { dueOn, kind, personId, workId },
  }: {
    answer: z.output<typeof answerSchema>;
    by: string;
    now: Date;
    organizationId: string;
    row: ForNewPerson;
  },
): Promise<boolean> {
  if (answer === "yes") {
    const finished = await finishWork(tx, {
      facts: { confirmedById },
      now,
      organizationId,
      workId,
    });

    return finished.status === "done";
  }

  // Anything else keeps its day, and stays on it until it's done.
  if (kind !== "say") {
    return refuse("notAQuestion");
  }

  const db = systemDb(tx, organizationId);

  const person = await db.teamsPerson.findFirstOrThrow({ include: CLOCK, where: { id: personId } });

  const { hours, timeZone } = readClock(person);
  const today = getDateInTimeZone({ date: now, timeZone });

  await db.teamsWork.updateMany({
    data: { dueOn: addWorkingDays(latest(dueOn, today), ASK_AGAIN_IN, hours.days) },
    where: { doneOn: null, id: workId },
  });

  return false;
}

/** Whoever a row names says it's done, they met, or that somebody is ready. */
export const answerForNewPerson = defineOwnChange({
  input: z.strictObject({ answer: answerSchema, workId: uuidSchema() }),
  name: "answerForNewPerson",
  output: z.object({ isDone: z.boolean() }),
  run: async ({ actor: { organizationId, personId: by }, now, tx }, { answer, workId }) => {
    const [row] = await readOpenRows(systemDb(tx, organizationId), { id: workId });

    return row?.who.id === by
      ? { isDone: await answerRow(tx, { answer, by, now, organizationId, row }) }
      : notThere();
  },
});

/** Whoever leads somebody may say it too, for when the one it's asked of is out. */
export const answerForWhoTheyLead = defineTeamsChange({
  input: z.strictObject({ answer: answerSchema, workId: uuidSchema() }),
  name: "answerForWhoTheyLead",
  needs: "leads",
  output: z.object({ isDone: z.boolean() }),
  reach: "people",
  run: async ({ actor: { organizationId, personId: by }, db, now, tx }, { answer, workId }) => {
    const isReached = await db.teamsWork.count({ where: { id: workId, personId: { not: by } } });

    const [row] = isReached ? await readOpenRows(systemDb(tx, organizationId), { id: workId }) : [];

    if (!row) {
      return notThere();
    }

    const isDone = await answerRow(tx, { answer, by, now, organizationId, row });

    return {
      aboutId: row.personId,
      after: { answer, title: row.title },
      before: null,
      output: { isDone },
    };
  },
  tool: false,
});
