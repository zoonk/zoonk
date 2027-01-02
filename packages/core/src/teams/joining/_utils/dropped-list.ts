import { type TeamsImport, desc, foundRow, tables } from "@zoonk/db";
import "server-only";
import { addDays } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";
import { notThere, refuse } from "../../access/teams-answer";
import { MAX_CELL, MAX_COLUMNS, MAX_FILE_NAME, MAX_ROWS, UNDO_DAYS } from "./list-contract";

type ListKind = TeamsImport["kind"];

const rowSchema = z.array(z.string().max(MAX_CELL)).max(MAX_COLUMNS);

/** Only for people to read, so a longer one is cut. */
const nameSchema = z
  .string()
  .trim()
  .transform((name) => name.slice(0, MAX_FILE_NAME))
  .nullable();

const sheetSchema = z.object({
  /** The lines around the tables of a document, which are often a title or a note. */
  isAside: z.boolean().default(false),
  name: nameSchema,
  rows: z.array(rowSchema).max(MAX_ROWS),
});

export const droppedListInput = z.strictObject({
  fileName: nameSchema,
  /** Of a spreadsheet or a text. A document may say more in its pictures. */
  isWhole: z.boolean().default(true),
  // Each has a line at least, and `readSentRows` counts them together.
  sheets: z.array(sheetSchema).max(MAX_ROWS),
});

export const startedListOutput = z.object({ id: uuidSchema() });

export async function startList(
  db: PeopleDb,
  { lines, ...list }: { fileName: string | null; kind: ListKind; lines: number; rows: object },
) {
  const { id } = foundRow(await db.insert(tables.teamsImports).values(list).returning());
  const { fileName } = list;
  return { aboutId: id, after: { fileName, lines }, before: null, output: { id } };
}

/** What somebody said of a list before it's added, kept on it. */
export async function saveRows(db: PeopleDb, { listId, rows }: { listId: string; rows: object }) {
  const { rowCount } = await db
    .update(tables.teamsImports)
    .set({ rows })
    .where(matching.teamsImports({ appliedAt: { isNull: true }, id: listId }));

  return rowCount
    ? { aboutId: listId, after: null, before: null, output: { id: listId } }
    : refuse("alreadyAdded");
}

export function getUndoEnd(appliedAt: Date): Date {
  return addDays(appliedAt, UNDO_DAYS);
}

/** The lists somebody can still undo by their days, the newest first. */
export function listRecent(db: PeopleDb, { kind, now }: { kind: ListKind; now: Date }) {
  return db.query.teamsImports.findMany({
    orderBy: (row) => [desc(row.appliedAt), desc(row.id)],
    where: { appliedAt: { gt: addDays(now, -UNDO_DAYS) }, kind },
  });
}

export async function findToUndo(
  db: PeopleDb,
  { kind, listId, now }: { kind: ListKind; listId: string; now: Date },
) {
  const list = await db.query.teamsImports.findFirst({ where: { id: listId, kind } });

  if (!list?.appliedAt) {
    return notThere();
  }

  return list.undoneAt || getUndoEnd(list.appliedAt) <= now ? refuse("tooLate") : list;
}
