import { type TeamsImport, desc, foundRow, tables } from "@zoonk/db";
import "server-only";
import { addDays } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../../access/company-db";
import { notThere, refuse } from "../../access/teams-answer";
import {
  MAX_CELL,
  MAX_COLUMNS,
  MAX_FILE_NAME,
  MAX_ROWS,
  MAX_SHEETS,
  UNDO_DAYS,
} from "./list-contract";

type ListKind = TeamsImport["kind"];

const rowSchema = z.array(z.string().max(MAX_CELL)).max(MAX_COLUMNS);

const sheetSchema = z.object({
  name: z.string().max(MAX_FILE_NAME).nullable(),
  rows: z.array(rowSchema).max(MAX_ROWS),
});

export const droppedListInput = z.strictObject({
  fileName: z.string().trim().max(MAX_FILE_NAME).nullable(),
  sheets: z.array(sheetSchema).max(MAX_SHEETS),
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
