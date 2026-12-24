import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { type SystemDb, systemDb } from "../access/system-db";
import { notThere, refuse } from "../access/teams-answer";
import { readToday } from "../people/_utils/read-today";
import { checkThings } from "./_utils/check-things";
import { readRows } from "./_utils/month-rows";
import {
  type TeamsPath,
  bringUpToDate,
  findWhoIsInIt,
  giveRows,
  holdWhoIsInIt,
  moveRow,
  readGivings,
  saveRows,
  updateGiven,
} from "./_utils/path-givings";
import {
  MAX_ROWS,
  type PathThing,
  type SavedRow,
  isPicked,
  pathThingSchema,
  pathTitleSchema,
} from "./path-contract";

const changeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("title"), title: pathTitleSchema }),
  z.strictObject({
    /** Null: after every other one of its day. Left out, it stays where it is. */
    before: uuidSchema().nullable().optional(),
    kind: z.literal("row"),
    rowId: uuidSchema().optional(),
    thing: pathThingSchema,
  }),
  z.strictObject({ kind: z.literal("takeOut"), rowId: uuidSchema() }),
]);

function thingOf(thing: PathThing): string {
  if (thing.kind === "learn") {
    return `learn:${thing.trainingId}`;
  }

  return thing.kind === "practice" ? `practice:${thing.situationId}` : thing.kind;
}

function namedIn(thing: PathThing | undefined): string | null {
  if (thing?.kind === "learn") {
    return thing.trainingId;
  }

  if (thing?.kind === "practice") {
    return thing.situationId;
  }

  return thing?.who?.kind === "person" ? thing.who.personId : null;
}

/** Another course in a row's place is another row: what people did with the first one stays what it was. */
function toChanged(old: SavedRow | undefined, thing: PathThing): SavedRow {
  return old && thingOf(old.thing) === thingOf(thing)
    ? { ...old, thing }
    : { given: [], id: randomUUID(), thing };
}

function putIn(
  rows: readonly SavedRow[],
  { before, old, row }: { before?: string | null; old?: SavedRow; row: SavedRow },
): SavedRow[] {
  const others = rows.filter(({ id }) => id !== old?.id);
  const place = before === undefined && old ? rows.indexOf(old) : -1;
  const at = place === -1 ? others.findIndex(({ id }) => id === before) : place;
  return at === -1 ? [...others, row] : others.toSpliced(at, 0, row);
}

function listGiven({ given }: SavedRow): string[] {
  return given.map(({ assignmentId }) => assignmentId);
}

async function stopRow(
  db: SystemDb,
  { now: stoppedAt, row }: { now: Date; row: SavedRow },
): Promise<void> {
  await db.teamsAssignment.updateMany({
    data: { stoppedAt },
    where: { id: { in: listGiven(row) }, stoppedAt: null },
  });
}

/**
 * Only a course or a practice is something to finish once it began: a task without its row would forget who
 * says it's done.
 */
async function dropTasks(db: SystemDb, row: SavedRow): Promise<void> {
  await db.teamsWork.deleteMany({
    where: {
      assignmentId: { in: listGiven(row) },
      doneOn: null,
      kind: { in: ["meeting", "task"] },
    },
  });
}

type RowChange = Exclude<z.output<typeof changeSchema>, { kind: "title" }>;

async function changeRow(
  tx: TransactionClient,
  {
    change,
    now,
    organizationId,
    path,
  }: { change: RowChange; now: Date; organizationId: string; path: TeamsPath },
): Promise<number> {
  const db = systemDb(tx, organizationId);
  const { id: pathId } = path;
  const rows = readRows(path);
  const old = rows.find(({ id }) => id === change.rowId);

  if (change.rowId && !old) {
    return notThere();
  }

  if (!old && rows.length >= MAX_ROWS) {
    return refuse("tooMany");
  }

  const { today } = await readToday(db, now);
  const givings = await readGivings(db, path);
  const row = change.kind === "row" ? toChanged(old, change.thing) : null;

  const missing = givings
    .filter(({ assignmentOf }) => row && !assignmentOf.has(row.id))
    .map(({ giving }) => giving);

  const [saved] = row ? await giveRows(db, { givings: missing, pathId, rows: [row] }) : [];

  const next =
    saved && change.kind === "row"
      ? putIn(rows, { before: change.before, old, row: saved })
      : rows.filter(({ id }) => id !== change.rowId);

  // What was given is known by its rows, so a month that's with people keeps one of them.
  if (givings.length > 0 && !next.some(({ thing }) => isPicked(thing))) {
    return refuse("lastRow");
  }

  await saveRows(db, { path, rows: next });

  if (old && saved?.id === old.id) {
    await updateGiven(db, saved);
    await holdWhoIsInIt(tx, { organizationId, pathId, today });
    await moveRow(tx, { after: saved, before: old, organizationId, today });
  } else if (old) {
    await stopRow(db, { now, row: old });
    await holdWhoIsInIt(tx, { organizationId, pathId, today });
    await dropTasks(db, old);
  }

  const { inIt, touched } = await findWhoIsInIt(db, { pathId, today });
  await bringUpToDate(tx, { now, organizationId, personIds: touched });
  return inIt.length;
}

/**
 * Whoever is still in the month has what they haven't started changed too: a new row on its day, another day,
 * or nothing where one was taken out.
 */
export const changePath = defineTeamsChange({
  input: z.strictObject({ change: changeSchema, pathId: uuidSchema() }),
  name: "changePath",
  needs: "writes",
  output: z.object({ pathId: uuidSchema(), people: z.int() }),
  reach: "company",
  run: async ({ actor: { organizationId }, db, now, tx }, { change, pathId }) => {
    const path = await db.teamsPath.findFirst({ where: { id: pathId } });

    if (!path) {
      return notThere();
    }

    const { title } = path;

    if (change.kind === "title") {
      if ((await db.teamsPath.count({ where: { id: { not: pathId }, title: change.title } })) > 0) {
        return refuse("nameTaken");
      }

      await saveRows(systemDb(tx, organizationId), {
        path,
        rows: readRows(path),
        title: change.title,
      });

      return {
        aboutId: pathId,
        after: { title: change.title },
        before: { title },
        output: { pathId, people: 0 },
      };
    }

    // A row moves to another day with what it holds, even a course whose document changed since.
    if (change.kind === "row") {
      const held = readRows(path).find(({ id }) => id === change.rowId)?.thing;

      if (held?.kind !== change.thing.kind || namedIn(held) !== namedIn(change.thing)) {
        await checkThings({ db, organizationId, tx }, [change.thing]);
      }
    }

    const people = await changeRow(tx, { change, now, organizationId, path });
    return { aboutId: pathId, after: { title }, before: { title }, output: { pathId, people } };
  },
  tool: false,
});
