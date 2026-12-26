import "server-only";
import { jsonAt } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { checkOpen } from "../access/check-open";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { getSchoolTag } from "../access/school-tags";
import { workInSchool } from "../access/work-in-school";
import {
  type TakenWork,
  delaySchoolWork,
  finishSchoolWork,
  oweSchoolWorks,
} from "../due/school-due";
import { readMarkBook } from "../marks/read-mark-book";
import { isSharedWith, readSharedPaper } from "../marks/read-shared-paper";
import { saysYear } from "../marks/report-card";
import { readAsks } from "../messages/message-asks";
import { getSchoolLanguage } from "../messages/read-message";
import { listFamilies, writeMessage } from "../messages/write-message";

export const YEAR_WORK = "tellYear";

/** In the transaction that shares a year, or the last term it waits for: one word owed for each student. */
export async function oweYearWords(
  db: SchoolsDb,
  { dueAt, enrollmentIds }: { dueAt: Date; enrollmentIds: readonly string[] },
): Promise<void> {
  const years = await db.query.termResults.findMany({
    columns: { id: true },
    where: {
      classSubjectId: { isNull: true },
      enrollmentId: { in: [...enrollmentIds] },
      familySeesAt: { isNotNull: true },
      termKey: { isNull: true },
    },
  });

  await oweSchoolWorks(db, { dueAt, kind: YEAR_WORK, rowIds: years.map(({ id }) => id) });
}

/** The hours of this year they were told about already. */
async function listTold(
  db: SchoolsDb,
  { aboutId, enrollmentId }: { aboutId: string; enrollmentId: string },
): Promise<string[]> {
  const messages = await db.query.schoolMessages.findMany({
    where: {
      RAW: (row) => jsonAt(row.asks, ["kind"]).eq("year"),
      aboutId,
      senderId: { isNull: true },
    },
  });

  return messages.flatMap(({ asks: stored }) => {
    const asks = readAsks(stored);
    return asks?.kind === "year" && asks.enrollmentId === enrollmentId ? [asks.sharedAt] : [];
  });
}

/** Whether the page the message opens has the year on it. It waits there for every term to be shared too. */
async function isOnTheirPage({
  classId,
  db,
  now,
  personId,
  school,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  personId: string;
  school: SchoolFacts;
}): Promise<boolean> {
  const { students } = await readSharedPaper({
    book: await readMarkBook({ classId, db, now, school }),
    db,
    isShown: isSharedWith({ audience: "family", now }),
    personId,
    school,
  });

  return students.some((student) => saysYear(student));
}

/**
 * Tells a family that how the year ended is there to read, never what it says. Everything is read as it's
 * written: a year taken back tells nobody, one put right before its hour is told once, and one put right after
 * is told once more.
 */
export async function tellYear({
  rowId,
  schoolId,
}: Pick<TakenWork, "rowId" | "schoolId">): Promise<void> {
  const now = new Date();
  const due = { kind: YEAR_WORK, rowId } as const;
  const asked = { action: "change", area: "messages", audiences: ["staff"] } as const;

  await workInSchool(schoolId, async ({ db, school }) => {
    const year = await db.query.termResults.findFirst({
      where: { id: rowId },
      with: { enrollment: { columns: { personId: true } } },
    });

    if (year?.familySeesAt && year.familySeesAt > now) {
      await delaySchoolWork(db, { ...due, dueAt: year.familySeesAt });
      return;
    }

    // Whoever takes it off the list is the one who tells them.
    if (!(await finishSchoolWork(db, due)) || !year?.familySeesAt) {
      return;
    }

    const { classId, enrollment, enrollmentId } = year;
    const sharedAt = year.familySeesAt.toISOString();
    const aboutId = enrollment.personId;
    const told = await listTold(db, { aboutId, enrollmentId });

    if (
      told.includes(sharedAt) ||
      checkOpen(school, asked) !== "open" ||
      !(await isOnTheirPage({ classId, db, now, personId: aboutId, school }))
    ) {
      return;
    }

    const { recipients } = await listFamilies(db, [aboutId], { whoSee: true });

    await writeMessage({
      db,
      dueAt: now,
      message: {
        aboutId,
        asks: { enrollmentId, isAgain: told.length > 0, kind: "year", sharedAt },
        language: getSchoolLanguage(school),
        senderId: null,
        words: "",
      },
      recipients,
      school,
    });
  });

  revalidateCacheTags([getSchoolTag({ area: "messages", schoolId })]);
}
