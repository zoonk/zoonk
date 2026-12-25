import "server-only";
import { type TeamsRow } from "@zoonk/db/teams-models";
import { addDays } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../../access/company-db";
import { notThere, refuse } from "../../access/teams-answer";
import { MAX_CELL, MAX_COLUMNS, MAX_FILE_NAME, MAX_ROWS, UNDO_DAYS } from "./list-contract";

type ListKind = TeamsRow<"TeamsImport">["kind"];

export const droppedListInput = z.strictObject({
  fileName: z.string().trim().max(MAX_FILE_NAME).nullable(),
  rows: z.array(z.array(z.string().max(MAX_CELL)).max(MAX_COLUMNS)).max(MAX_ROWS),
});

export const startedListOutput = z.object({ id: uuidSchema() });

export async function startList(
  db: PeopleDb,
  { lines, ...list }: { fileName: string | null; kind: ListKind; lines: number; rows: object },
) {
  const { id } = await db.teamsImport.create({ data: list });
  const { fileName } = list;
  return { aboutId: id, after: { fileName, lines }, before: null, output: { id } };
}

export function getUndoEnd(appliedAt: Date): Date {
  return addDays(appliedAt, UNDO_DAYS);
}

/** The lists somebody can still undo by their days, the newest first. */
export function listRecent(db: PeopleDb, { kind, now }: { kind: ListKind; now: Date }) {
  return db.teamsImport.findMany({
    orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
    where: { appliedAt: { gt: addDays(now, -UNDO_DAYS) }, kind },
  });
}

export async function findToUndo(
  db: PeopleDb,
  { kind, listId, now }: { kind: ListKind; listId: string; now: Date },
) {
  const list = await db.teamsImport.findFirst({ where: { id: listId, kind } });

  if (!list?.appliedAt) {
    return notThere();
  }

  return list.undoneAt || getUndoEnd(list.appliedAt) <= now ? refuse("tooLate") : list;
}
