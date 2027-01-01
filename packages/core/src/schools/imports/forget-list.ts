import "server-only";
import { isDeepStrictEqual } from "node:util";
import { eq, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { type Held, lockRecords, readHeld } from "../data/hold-records";
import { finishSchoolWork, oweSchoolWork, takeDueSchoolWork } from "../due/school-due";
import { forgetLines } from "./forget-lines";
import { openContent } from "./import-content";
import { UNDO_DAYS } from "./see-import";

function addUndoDays(from: Date): Date {
  return new Date(from.getTime() + UNDO_DAYS * MS_PER_DAY);
}

/** Owed the moment a list comes in, so one nobody finished goes too. */
export function oweForgetting(db: SchoolsDb, { importId, now }: { importId: string; now: Date }) {
  return oweSchoolWork(db, { dueAt: addUndoDays(now), kind: "forgetList", rowId: importId });
}

/** Whether a list says something about anybody whose records the school was asked to keep. */
export async function namesHeld(
  db: SchoolsDb,
  { content, held: { everyone, ids } }: { content: string; held: Held },
): Promise<boolean> {
  if (everyone || ids.length === 0 || content === "") {
    return everyone;
  }

  const people = await db.query.schoolPeople.findMany({ where: { id: { in: ids } } });
  const names = people.map((one) => [one.givenName, one.familyName].filter(Boolean).join(" "));
  const list = openContent(content);
  return !isDeepStrictEqual(forgetLines(list, { ids, names }), list);
}

/**
 * The people it brought stay. The list itself, with everyone's names in it, goes for good, or waits for the last day
 * somebody asked the school to keep what it says.
 */
async function forgetList({
  importId,
  now,
  schoolId,
}: {
  importId: string;
  now: Date;
  schoolId: string;
}): Promise<void> {
  await workInSchool(schoolId, async ({ db }) => {
    const work = { kind: "forgetList", rowId: importId } as const;
    const row = await db.query.schoolImports.findFirst({ where: { id: importId } });
    const undoable = row?.savedAt && addUndoDays(row.savedAt);

    await lockRecords(db, schoolId);
    const held = await readHeld(db, { now, schoolId });
    await finishSchoolWork(db, work);

    if (undoable && undoable > now) {
      await oweSchoolWork(db, { ...work, dueAt: undoable });
      return;
    }

    if (row && (await namesHeld(db, { content: row.content, held }))) {
      await oweSchoolWork(db, { ...work, dueAt: new Date(now.getTime() + MS_PER_DAY) });
      return;
    }

    await db.delete(tables.schoolImports).where(eq(tables.schoolImports.id, importId));
  });
}

const BATCH = 100;

/** One batch of the lists nobody can undo anymore, in every school, and whether there are more. */
export async function forgetDueLists({ now = new Date() }: { now?: Date } = {}): Promise<boolean> {
  const due = await takeDueSchoolWork({ kind: "forgetList", limit: BATCH, now });

  for (const { rowId, schoolId } of due) {
    // oxlint-disable-next-line no-await-in-loop -- Each school's rows open in a transaction of their own.
    await forgetList({ importId: rowId, now, schoolId });
  }

  return due.length === BATCH;
}
