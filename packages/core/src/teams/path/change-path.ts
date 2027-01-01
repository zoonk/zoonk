import "server-only";
import { randomUUID } from "node:crypto";
import { type TeamsPath, type TransactionClient, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";
import { notThere, refuse } from "../access/teams-answer";
import { readToday } from "../people/_utils/read-today";
import { giveMissingToAll } from "../work/give-missing";
import { askForLaws } from "../writing/ask-for-law";
import { checkThings, checkWho } from "./_utils/check-things";
import { readRows } from "./_utils/month-rows";
import {
  giveRows,
  holdWhoHasIt,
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
  listLearned,
  pathThingSchema,
  pathTitleSchema,
} from "./path-contract";

const changeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("title"), title: pathTitleSchema }),
  z.strictObject({
    /** Null: after every other one of its day. Left out, it stays where it is. */
    before: uuidSchema().nullable().optional(),
    kind: z.literal("row"),
    /** Of a row this adds, so the same press sent again adds one. */
    newId: uuidSchema().optional(),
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
function toChanged(
  old: SavedRow | undefined,
  { newId = randomUUID(), thing }: { newId?: string; thing: PathThing },
): SavedRow {
  return old && thingOf(old.thing) === thingOf(thing)
    ? { ...old, thing }
    : { given: [], id: newId, thing };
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
  await db
    .update(tables.teamsAssignments)
    .set({ stoppedAt })
    .where(matching.teamsAssignments({ id: { in: listGiven(row) }, stoppedAt: { isNull: true } }));
}

/**
 * Only a course or a practice is something to finish once it began: a task without its row would forget who
 * says it's done.
 */
async function dropTasks(db: SystemDb, row: SavedRow): Promise<void> {
  await db
    .delete(tables.teamsWorks)
    .where(
      matching.teamsWorks({
        assignmentId: { in: listGiven(row) },
        doneOn: { isNull: true },
        kind: { in: ["meeting", "task"] },
      }),
    );
}

/** Without a plan nobody writes it, and nobody would ask for it again once there is one. */
async function askForRow(
  tx: TransactionClient,
  { row, ...asking }: { now: Date; organizationId: string; row: SavedRow; userId: string },
): Promise<void> {
  const asked = await askForLaws(tx, { ...asking, trainingIds: listLearned([row.thing]) });

  if (asked === "noPlan") {
    refuse("noPlan");
  }
}

type RowChange = Exclude<z.output<typeof changeSchema>, { kind: "title" }>;

async function changeRow(
  tx: TransactionClient,
  {
    change,
    now,
    organizationId,
    path,
    userId,
  }: { change: RowChange; now: Date; organizationId: string; path: TeamsPath; userId: string },
): Promise<void> {
  const db = systemDb(tx, organizationId);
  const { id: pathId } = path;
  const rows = readRows(path);
  const old = rows.find(({ id }) => id === change.rowId);

  if (change.rowId && !old) {
    notThere();
  }

  if (!old && rows.length >= MAX_ROWS) {
    refuse("tooMany");
  }

  const { today } = await readToday(db, now);
  const givings = await readGivings(db, path);
  const row = change.kind === "row" ? toChanged(old, change) : null;

  const missing = givings
    .filter(({ assignmentOf }) => row && !assignmentOf.has(row.id))
    .map(({ giving }) => giving);

  const [saved] = row ? await giveRows(db, { givings: missing, pathId, rows: [row], today }) : [];

  const next =
    saved && change.kind === "row"
      ? putIn(rows, { before: change.before, old, row: saved })
      : rows.filter(({ id }) => id !== change.rowId);

  // What was given is known by its rows, so a month that's with people keeps one of them.
  if (givings.length > 0 && !next.some(({ thing }) => isPicked(thing))) {
    refuse("lastRow");
  }

  await saveRows(db, { path, rows: next });
  const kept = old && saved?.id === old.id ? { after: saved, before: old } : null;

  if (kept) {
    await updateGiven(db, kept.after);
  } else if (old) {
    await stopRow(db, { now, row: old });
  }

  const personIds = await holdWhoHasIt(tx, { organizationId, pathId, today });

  if (row && missing.length > 0) {
    await askForRow(tx, { now, organizationId, row, userId });
  }

  if (kept) {
    await moveRow(tx, { ...kept, organizationId, today });
  } else if (old) {
    await dropTasks(db, old);
  }

  await giveMissingToAll(tx, { now, organizationId, personIds });
}

/**
 * Whoever is still in the month has what they haven't started changed too: a new row on its day, another day,
 * or nothing where one was taken out.
 */
export const changePath = defineTeamsChange({
  input: z.strictObject({ change: changeSchema, pathId: uuidSchema() }),
  name: "changePath",
  needs: "writes",
  output: z.object({ pathId: uuidSchema() }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, db, now, tx }, { change, pathId }) => {
    const path = await db.query.teamsPaths.findFirst({ where: { id: pathId } });

    if (!path) {
      return notThere();
    }

    const { title } = path;

    if (change.kind === "title") {
      if (
        (await db.$count(
          tables.teamsPaths,
          matching.teamsPaths({ id: { ne: pathId }, title: change.title }),
        )) > 0
      ) {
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
        output: { pathId },
      };
    }

    const changed = { aboutId: pathId, after: { title }, before: { title }, output: { pathId } };

    // A row moves to another day with what it holds, even a course whose document changed since.
    if (change.kind === "row") {
      const rows = readRows(path);

      if (rows.some(({ id }) => id === change.newId)) {
        return { ...changed, isRepeat: true };
      }

      const held = rows.find(({ id }) => id === change.rowId)?.thing;

      if (held?.kind !== change.thing.kind || namedIn(held) !== namedIn(change.thing)) {
        await checkWho(db, [change.thing]);
        await checkThings({ db, organizationId, tx }, [change.thing]);
      }
    }

    await changeRow(tx, { change, now, organizationId, path, userId });
    return changed;
  },
  tool: false,
});
