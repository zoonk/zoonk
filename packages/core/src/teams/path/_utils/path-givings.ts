import "server-only";
import {
  asc,
  foundRow,
  matching,
  tables,
  type TeamsAssignment,
  type TransactionClient,
} from "@zoonk/db";
import { type TeamsRow } from "@zoonk/db/teams-models";
import { latest } from "@zoonk/utils/calendar-day";
import { type SystemDb, systemDb } from "../../access/system-db";
import { refuse } from "../../access/teams-answer";
import { readOften } from "../../giving/_utils/law-giving";
import { CLOCK, readClock } from "../../messages/owe-message";
import { lockPeople } from "../../work/_utils/lock-people";
import { GIVE_LOT } from "../../work/give-lot";
import { giveMissing } from "../../work/give-missing";
import { type PathThing, type SavedRow, isPicked } from "../path-contract";
import { BEFORE_DAY_ONE, sortRows } from "../path-parts";
import { addWorkingDays } from "./month-days";
import { readRows } from "./month-rows";

export type TeamsPath = TeamsRow<"TeamsPath">;

type LiveAssignment = TeamsAssignment & { targets: TeamsRow<"TeamsAssignmentTarget">[] };

export type Giving = {
  createdAt: Date;
  forEveryone: boolean;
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

export async function readGivings(db: SystemDb, path: Pick<TeamsPath, "id" | "rows">) {
  const assignments = await db.query.teamsAssignments.findMany({
    with: { targets: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { pathId: path.id, stoppedAt: { isNull: true } },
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
    checkerId: thing.who?.kind === "person" ? thing.who.personId : null,
    kind: thing.kind === "meet" ? ("meeting" as const) : ("task" as const),
    words: thing.words,
  };
}

async function giveRow(
  db: SystemDb,
  {
    everyMonths,
    giving,
    pathId,
    row,
  }: { everyMonths: number | null; giving: Giving; pathId: string; row: SavedRow },
): Promise<SavedRow["given"][number]> {
  const { createdAt, forEveryone, from, givenById, groupIds, personIds, whoeverJoins } = giving;

  const { id: assignmentId } = foundRow(
    await db
      .insert(tables.teamsAssignments)
      .values({
        ...toColumns(row.thing),
        createdAt,
        everyMonths,
        forEveryone,
        givenById,
        pathId,
        whoeverJoins,
      })
      .returning(),
  );

  const rows = [
    ...groupIds.map((groupId) => ({ assignmentId, groupId })),
    ...personIds.map((personId) => ({ assignmentId, personId })),
  ];

  if (rows.length > 0) {
    await db.insert(tables.teamsAssignmentTargets).values(rows);
  }

  return { assignmentId, from };
}

export async function giveRows(
  db: SystemDb,
  { givings, pathId, rows }: { givings: readonly Giving[]; pathId: string; rows: SavedRow[] },
): Promise<SavedRow[]> {
  return Promise.all(
    rows.map(async (row) => {
      const { given, thing } = row;

      if (!isPicked(thing)) {
        return row;
      }

      const everyMonths =
        thing.kind === "learn"
          ? await readOften(db, { what: { kind: "training", trainingId: thing.trainingId } })
          : null;

      const made = await Promise.all(
        givings.map((giving) => giveRow(db, { everyMonths, giving, pathId, row })),
      );

      return { ...row, given: [...given, ...made] };
    }),
  );
}

/** Two people changing one month at once would each write over the other, so the second one looks again. */
export async function saveRows(
  db: SystemDb,
  { path, rows, title = path.title }: { path: TeamsPath; rows: SavedRow[]; title?: string },
): Promise<void> {
  const count =
    (
      await db
        .update(tables.teamsPaths)
        .set({ rows: sortRows(rows), title })
        .where(matching.teamsPaths({ id: path.id, updatedAt: { eq: path.updatedAt } }))
    ).rowCount ?? 0;

  if (count === 0) {
    refuse("changedSince");
  }
}

type OneMonth = { pathId: string; today: Date };

export async function findWhoIsInIt(db: SystemDb, { pathId, today }: OneMonth): Promise<string[]> {
  const works = await db
    .selectDistinct({ personId: tables.teamsWorks.personId })
    .from(tables.teamsWorks)
    .where(
      matching.teamsWorks({
        assignment: { pathId },
        dueOn: { gte: today },
        person: { leftOn: { isNull: true } },
        round: 1,
      }),
    );

  return works.map(({ personId }) => personId);
}

/**
 * Whoever a change to it reaches, held after what they're given changes and before what they have of it does:
 * that may be the last thing somebody has in it.
 */
export async function holdWhoHasIt(
  tx: TransactionClient,
  { organizationId, pathId, today }: OneMonth & { organizationId: string },
): Promise<string[]> {
  const works = await systemDb(tx, organizationId).teamsWork.findMany({
    distinct: ["personId"],
    select: { personId: true },
    where: {
      OR: [{ doneOn: null }, { dueOn: { gte: today } }],
      assignment: { pathId },
      person: { leftOn: null },
    },
  });

  const personIds = works.map(({ personId }) => personId);
  await lockPeople(tx, { organizationId, personIds });
  return personIds;
}

function toPlace(day: number): number {
  return day === BEFORE_DAY_ONE ? -1 : day - 1;
}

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

  const works = await db.query.teamsWorks.findMany({
    with: { person: { ...CLOCK } },
    where: {
      assignmentId: { in: before.given.map(({ assignmentId }) => assignmentId) },
      doneOn: { isNull: true },
      round: 1,
      startedOn: { isNull: true },
    },
  });

  const toNewDay = ({ dueOn, person }: (typeof works)[number]) =>
    Number(latest(addWorkingDays(dueOn ?? today, moved, readClock(person).hours.days), today));

  // Whoever started on one day moves to one day, so hundreds of people are a few writes.
  await Promise.all(
    [...Map.groupBy(works, (work) => toNewDay(work))].map(([day, them]) =>
      db
        .update(tables.teamsWorks)
        .set({ dueOn: new Date(day) })
        .where(matching.teamsWorks({ id: { in: them.map(({ id }) => id) } })),
    ),
  );
}

export async function updateGiven(
  db: SystemDb,
  { given, thing }: Pick<SavedRow, "given" | "thing">,
): Promise<void> {
  await db
    .update(tables.teamsAssignments)
    .set(toColumns(thing))
    .where(
      matching.teamsAssignments({ id: { in: given.map(({ assignmentId }) => assignmentId) } }),
    );
}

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
