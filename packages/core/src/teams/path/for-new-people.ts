import "server-only";
import { type Filter, type TransactionClient, asc, db, foundRow, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  defineOwnChange,
  defineOwnRead,
  defineTeamsChange,
} from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";
import { type TeamsActor, holdsNeed } from "../access/teams-actor";
import { notThere, refuse } from "../access/teams-answer";
import { readTimeZone } from "../lessons/_utils/read-returns";
import { CLOCK, readClock } from "../messages/owe-message";
import { whereTheyMayLead } from "../people/_utils/find-leads";
import { personLookSchema } from "../people/person-look-contract";
import { finishWork } from "../work/finish-work";
import { type Who, findPlaces } from "./_utils/find-who";
import { addWorkingDays } from "./_utils/month-days";
import { compareHours } from "./path-parts";

const MOST_ROWS = 200;

const ASK_AGAIN_IN = 5;

export type ForNewPerson = {
  at: string | null;
  dueOn: Date;
  isBefore: boolean;
  kind: "do" | "meet" | "say";
  personId: string;
  personName: string;
  title: string;
  who: Who;
  workId: string;
};

type Row = ForNewPerson & { isDone: boolean; waits: boolean };

function byDayThenHour(a: ForNewPerson, b: ForNewPerson): number {
  return Number(a.dueOn) - Number(b.dueOn) || compareHours(a.at, b.at);
}

async function readRows(client: SystemDb, where: Filter<"teamsWorks">): Promise<Row[]> {
  const works = await client.query.teamsWorks.findMany({
    orderBy: (row) => [asc(row.dueOn), asc(row.id)],
    where: {
      AND: [where],
      assignment: { pathId: { isNotNull: true } },
      kind: { in: ["meeting", "task"] },
      person: { leftOn: { isNull: true } },
    },
    with: {
      assignment: { columns: { checkerId: true, pathId: true, words: true } },
      person: { columns: { id: true, name: true } },
    },
  });

  const places = await findPlaces(client, works);

  const rows = works.flatMap(({ assignment, doneOn, dueOn, id: workId, person }) => {
    const { given, who } = places.get(workId) ?? {};
    const thing = given?.row.thing;

    return dueOn && who && thing && "who" in thing
      ? [
          {
            at: thing.at,
            dueOn,
            isBefore: thing.day === 0,
            isDone: doneOn !== null,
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
      ? await client.query.teamsWorks.findMany({
          columns: { dueOn: true, personId: true },
          where: {
            assignment: { pathId: { isNotNull: true } },
            doneOn: { isNull: true },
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

export async function listForNewPeople(
  client: SystemDb,
  { personId, runs, today }: { personId: string; runs: boolean; today: Date },
): Promise<ForNewPerson[]> {
  const rows = await readRows(client, {
    OR: [
      { assignment: { checkerId: personId } },
      { person: { buddyId: personId } },
      { person: await whereTheyMayLead(client, { personId, runs }) },
    ],
    doneOn: { isNull: true },
    personId: { ne: personId },
  });

  // What nobody ever ticked stays open, so the latest ones are what to show of a list this long.
  return rows
    .filter(
      ({ dueOn, isBefore, waits, who }) =>
        who.id === personId && !waits && (isBefore || dueOn <= today),
    )
    .slice(-MOST_ROWS);
}

const rowSchema = z.object({
  at: z.string().nullable(),
  dueOn: z.date(),
  isBefore: z.boolean(),
  kind: z.enum(["do", "meet", "say"]),
  leads: z.boolean(),
  look: personLookSchema,
  personId: uuidSchema(),
  personName: z.string(),
  title: z.string(),
  workId: uuidSchema(),
});

async function findLed(
  client: SystemDb,
  { actor: { leads, role }, personIds }: { actor: TeamsActor; personIds: readonly string[] },
): Promise<Set<string>> {
  if (holdsNeed({ leads: [], role }, "runs")) {
    return new Set(personIds);
  }

  const led = await client.query.teamsGroupPeople.findMany({
    where: { groupId: { in: [...leads] }, personId: { in: [...personIds] } },
  });

  return new Set(led.map(({ personId }) => personId));
}

export const seeNewPeopleToMe = defineOwnRead({
  input: z.strictObject({}),
  name: "seeNewPeopleToMe",
  output: z.object({ rows: z.array(rowSchema), today: z.date() }),
  run: async ({ actor, db: client, now }) => {
    const { organizationId, personId } = actor;
    const today = getDateInTimeZone({ date: now, timeZone: await readTimeZone(client) });
    const runs = holdsNeed({ leads: [], role: actor.role }, "runs");
    const system = systemDb(db, organizationId);
    const rows = await listForNewPeople(system, { personId, runs, today });

    const personIds = rows.map((row) => row.personId);

    const [led, lookOf] = await Promise.all([
      findLed(system, { actor, personIds }),
      system.findLooks(personIds),
    ]);

    return {
      rows: rows.map(({ who: _who, ...row }) => ({
        ...row,
        leads: led.has(row.personId),
        look: lookOf(row.personId),
      })),
      today,
    };
  },
});

const answerSchema = z.enum(["notYet", "yes"]);

/** "Not yet" is kept nowhere: the question comes back a week from today, however often it's said. */
async function answerRow(
  tx: TransactionClient,
  {
    answer,
    by: confirmedById,
    now,
    organizationId,
    row: { isDone, kind, personId, workId },
  }: {
    answer: z.output<typeof answerSchema>;
    by: string;
    now: Date;
    organizationId: string;
    row: Row;
  },
): Promise<{ isDone: boolean; isRepeat: boolean }> {
  if (answer === "yes") {
    const finished = await finishWork(tx, {
      facts: { confirmedById },
      now,
      organizationId,
      workId,
    });

    return { isDone: finished.status === "done", isRepeat: isDone };
  }

  if (kind !== "say") {
    return refuse("notAQuestion");
  }

  const client = systemDb(tx, organizationId);

  const person = foundRow(
    await client.query.teamsPeople.findFirst({ ...CLOCK, where: { id: personId } }),
  );

  const { hours, timeZone } = readClock(person);
  const today = getDateInTimeZone({ date: now, timeZone });
  const again = addWorkingDays(today, ASK_AGAIN_IN, hours.days);

  const count =
    (
      await client
        .update(tables.teamsWorks)
        .set({ dueOn: again })
        .where(matching.teamsWorks({ doneOn: { isNull: true }, dueOn: { lt: again }, id: workId }))
    ).rowCount ?? 0;

  return { isDone, isRepeat: count === 0 };
}

export const answerForNewPerson = defineOwnChange({
  input: z.strictObject({ answer: answerSchema, workId: uuidSchema() }),
  name: "answerForNewPerson",
  output: z.object({ isDone: z.boolean() }),
  run: async ({ actor: { organizationId, personId: by }, now, tx }, { answer, workId }) => {
    const [row] = await readRows(systemDb(tx, organizationId), { id: workId });

    return row?.who.id === by
      ? answerRow(tx, { answer, by, now, organizationId, row })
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
  run: async (
    { actor: { organizationId, personId: by }, db: client, now, tx },
    { answer, workId },
  ) => {
    const isReached = await client.$count(
      tables.teamsWorks,
      matching.teamsWorks({ id: workId, personId: { ne: by } }),
    );

    const [row] = isReached ? await readRows(systemDb(tx, organizationId), { id: workId }) : [];

    if (!row) {
      return notThere();
    }

    const { isDone, isRepeat } = await answerRow(tx, { answer, by, now, organizationId, row });

    return {
      aboutId: row.personId,
      after: { answer, title: row.title },
      before: null,
      isRepeat,
      output: { isDone },
    };
  },
  tool: false,
});
