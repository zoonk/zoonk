import "server-only";
import { type TeamsAssignment, type TransactionClient } from "@zoonk/db";
import { type TeamsRow } from "@zoonk/db/teams-models";
import { type SystemDb, systemDb } from "../../access/system-db";
import { refuse } from "../../access/teams-answer";
import { CLOCK, readClock } from "../../messages/owe-message";
import { latest } from "../../work/_utils/days";
import { GIVE_LOT } from "../../work/give-lot";
import { giveMissing } from "../../work/give-missing";
import { type PathThing, type SavedRow, isPicked } from "../path-contract";
import { BEFORE_DAY_ONE, sortRows } from "../path-parts";
import { addWorkingDays } from "./month-days";
import { readRows } from "./month-rows";

export type TeamsPath = TeamsRow<"TeamsPath">;

type LiveAssignment = TeamsAssignment & { targets: TeamsRow<"TeamsAssignmentTarget">[] };

/** One time the month was given: to everybody who comes, to teams' new people, or to one person from a day. */
export type Giving = {
  createdAt: Date;
  forEveryone: boolean;
  /** The day one person starts it. */
  from: string | null;
  givenById: string | null;
  groupIds: string[];
  personIds: string[];
  whoeverJoins: boolean;
};

/** Every row of one giving has its instant, its day and its people, so any of them says all of it. */
function toGiving(assignment: LiveAssignment, from: string | null): Giving {
  return {
    createdAt: assignment.createdAt,
    forEveryone: assignment.forEveryone,
    from,
    givenById: assignment.givenById,
    groupIds: assignment.targets.flatMap(({ groupId }) => groupId ?? []),
    personIds: assignment.targets.flatMap(({ personId }) => personId ?? []),
    whoeverJoins: assignment.whoeverJoins,
  };
}

function keyOf({ createdAt, from, groupIds, personIds }: Giving): string {
  return [createdAt.getTime(), from, ...groupIds, ...personIds].join("/");
}

/** Each time a month was given and goes on, with what gives each of its rows. */
export async function readGivings(db: SystemDb, path: Pick<TeamsPath, "id" | "rows">) {
  const assignments = await db.teamsAssignment.findMany({
    include: { targets: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: { pathId: path.id, stoppedAt: null },
  });

  const placeOf = new Map(
    readRows(path).flatMap(({ given, id: rowId }) =>
      given.map(({ assignmentId, from }) => [assignmentId, { from, rowId }] as const),
    ),
  );

  const placed = assignments.flatMap((assignment) => {
    const place = placeOf.get(assignment.id);

    return place
      ? [{ assignment, giving: toGiving(assignment, place.from), rowId: place.rowId }]
      : [];
  });

  return [...Map.groupBy(placed, ({ giving }) => keyOf(giving)).values()].flatMap((rows) => {
    const [first] = rows;

    return first
      ? [
          {
            assignmentOf: new Map(rows.map(({ assignment, rowId }) => [rowId, assignment])),
            giving: first.giving,
          },
        ]
      : [];
  });
}

/** What an assignment says of a row. Its day is the row's own, which each person's first day turns into a date. */
function toColumns(thing: PathThing) {
  const { at: atTime } = thing;

  if (thing.kind === "learn") {
    return { atTime, kind: "training" as const, trainingId: thing.trainingId };
  }

  if (thing.kind === "practice") {
    return { atTime, kind: "situation" as const, situationId: thing.situationId };
  }

  return {
    atTime,
    // Whoever is named by name. A lead or a buddy is somebody else for each new person.
    checkerId: thing.who?.kind === "person" ? thing.who.personId : null,
    kind: thing.kind === "meet" ? ("meeting" as const) : ("task" as const),
    words: thing.words,
  };
}

async function giveRow(
  db: SystemDb,
  { giving, pathId, row }: { giving: Giving; pathId: string; row: SavedRow },
): Promise<SavedRow["given"][number]> {
  const { createdAt, forEveryone, from, givenById, groupIds, personIds, whoeverJoins } = giving;

  const { id: assignmentId } = await db.teamsAssignment.create({
    data: { ...toColumns(row.thing), createdAt, forEveryone, givenById, pathId, whoeverJoins },
  });

  await db.teamsAssignmentTarget.createMany({
    data: [
      ...groupIds.map((groupId) => ({ assignmentId, groupId })),
      ...personIds.map((personId) => ({ assignmentId, personId })),
    ],
  });

  return { assignmentId, from };
}

/** Rows that come to be given now, each with what gives it. One nobody picked a course for waits. */
export async function giveRows(
  db: SystemDb,
  { givings, pathId, rows }: { givings: readonly Giving[]; pathId: string; rows: SavedRow[] },
): Promise<SavedRow[]> {
  return Promise.all(
    rows.map(async (row) =>
      isPicked(row.thing)
        ? {
            ...row,
            given: [
              ...row.given,
              ...(await Promise.all(givings.map((giving) => giveRow(db, { giving, pathId, row })))),
            ],
          }
        : row,
    ),
  );
}

/** Two people changing one month at once would each write over the other, so the second one looks again. */
export async function saveRows(
  db: SystemDb,
  { path, rows, title = path.title }: { path: TeamsPath; rows: SavedRow[]; title?: string },
): Promise<void> {
  const { count } = await db.teamsPath.updateMany({
    data: { rows: sortRows(rows), title },
    where: { id: path.id, updatedAt: path.updatedAt },
  });

  if (count === 0) {
    refuse("changedSince");
  }
}

/** Whoever has something of it to do, or whose month isn't over. */
export async function findWhoIsInIt(
  db: SystemDb,
  { pathId, today }: { pathId: string; today: Date },
): Promise<{ inIt: string[]; touched: string[] }> {
  const works = await db.teamsWork.findMany({
    distinct: ["personId", "dueOn"],
    select: { dueOn: true, personId: true },
    where: {
      OR: [{ doneOn: null }, { dueOn: { gte: today } }],
      assignment: { pathId },
      person: { leftOn: null },
    },
  });

  const ahead = works.filter(({ dueOn }) => dueOn && dueOn >= today);

  return {
    inIt: [...new Set(ahead.map(({ personId }) => personId))],
    touched: [...new Set(works.map(({ personId }) => personId))],
  };
}

/** A row's place among the days somebody works, where the day before the first is one back. */
function toPlace(day: number): number {
  return day === BEFORE_DAY_ONE ? -1 : day - 1;
}

/** Whoever hasn't done it has it on its new day, as far from the old one as the row moved. */
export async function moveRow(
  tx: TransactionClient,
  {
    after,
    before,
    organizationId,
    today,
  }: { after: SavedRow; before: SavedRow; organizationId: string; today: Date },
): Promise<void> {
  const moved = toPlace(after.thing.day) - toPlace(before.thing.day);

  if (moved === 0) {
    return;
  }

  const db = systemDb(tx, organizationId);

  const works = await db.teamsWork.findMany({
    include: { person: { include: CLOCK } },
    where: {
      assignmentId: { in: before.given.map(({ assignmentId }) => assignmentId) },
      doneOn: null,
      startedOn: null,
    },
  });

  const toNewDay = ({ dueOn, person }: (typeof works)[number]) =>
    Number(latest(addWorkingDays(dueOn ?? today, moved, readClock(person).hours.days), today));

  // Whoever started on one day moves to one day, so hundreds of people are a few writes.
  await Promise.all(
    [...Map.groupBy(works, (work) => toNewDay(work))].map(([day, them]) =>
      db.teamsWork.updateMany({
        data: { dueOn: new Date(day) },
        where: { id: { in: them.map(({ id }) => id) } },
      }),
    ),
  );
}

/** What gives a row, brought up to its new words, hour and whoever checks it. */
export async function updateGiven(
  db: SystemDb,
  { given, thing }: Pick<SavedRow, "given" | "thing">,
): Promise<void> {
  await db.teamsAssignment.updateMany({
    data: toColumns(thing),
    where: { id: { in: given.map(({ assignmentId }) => assignmentId) } },
  });
}

/** Makes the lists of everybody a change touches what they should be, however many they are. */
export async function bringUpToDate(
  tx: TransactionClient,
  { now, organizationId, personIds }: { now: Date; organizationId: string; personIds: string[] },
): Promise<void> {
  const lots = Array.from({ length: Math.ceil(personIds.length / GIVE_LOT) }, (_, index) =>
    personIds.slice(index * GIVE_LOT, (index + 1) * GIVE_LOT),
  );

  await lots.reduce<Promise<void>>(async (earlier, lot) => {
    await earlier;
    await giveMissing(tx, { now, organizationId, personIds: lot });
  }, Promise.resolve());
}
