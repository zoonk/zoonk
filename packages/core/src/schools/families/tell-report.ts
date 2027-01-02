import "server-only";
import { eq, foundRow, jsonAt, sql, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { checkOpen } from "../access/check-open";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolTag } from "../access/school-tags";
import { workInSchool } from "../access/work-in-school";
import {
  type TakenWork,
  delaySchoolWork,
  finishSchoolWork,
  oweSchoolWork,
  oweSchoolWorks,
} from "../due/school-due";
import { type MessageAsks, readAsks } from "../messages/message-asks";
import { getSchoolLanguage } from "../messages/read-message";
import { listFamilies, writeMessage } from "../messages/write-message";
import { toJson } from "../work/to-json";
import { readYear } from "../years/saved-year";

export const REPORT_WORK = "tellReport";

/** A family hears once about a term, so the word waits for the other subjects, and no longer than this. */
const WAIT_MS = 3 * MS_PER_DAY;

type ReportAsks = Extract<MessageAsks, { kind: "report" }>;
type ReportWork = Pick<TakenWork, "rowId" | "schoolId">;

/** In the transaction that shares a subject's term: one word owed for each student it's shared for, whoever shares next. */
export async function oweReportWords(
  db: SchoolsDb,
  { classSubjectId, dueAt, termKey }: { classSubjectId: string; dueAt: Date; termKey: string },
): Promise<void> {
  const rows = await db.query.termResults.findMany({
    columns: { enrollmentId: true, id: true },
    where: { classSubjectId, closedAt: { isNotNull: true }, familySeesAt: { eq: dueAt }, termKey },
  });

  const same = await db.query.termResults.findMany({
    columns: { enrollmentId: true, id: true },
    where: { enrollmentId: { in: rows.map(({ enrollmentId }) => enrollmentId) }, termKey },
  });

  const owed = await db.query.schoolDues.findMany({
    columns: { rowId: true },
    where: { kind: REPORT_WORK, rowId: { in: same.map(({ id }) => id) } },
  });

  const owedIds = new Set(owed.map(({ rowId }) => rowId));

  const waiting = new Set(
    same.flatMap(({ enrollmentId, id }) => (owedIds.has(id) ? [enrollmentId] : [])),
  );

  await oweSchoolWorks(db, {
    dueAt,
    kind: REPORT_WORK,
    rowIds: rows.flatMap(({ enrollmentId, id }) => (waiting.has(enrollmentId) ? [] : [id])),
  });
}

/** The word a family already has about this term. A year has a term 1 too, so the enrollment says which. */
async function findReportMessage(
  db: SchoolsDb,
  { aboutId, enrollmentId, termKey }: { aboutId: string; enrollmentId: string; termKey: string },
) {
  const messages = await db.query.schoolMessages.findMany({
    where: {
      RAW: (row) => jsonAt(row.asks, ["kind"]).eq("report"),
      aboutId,
      senderId: { isNull: true },
    },
  });

  return messages.find(({ asks: stored }) => {
    const asks = readAsks(stored);

    return (
      asks?.kind === "report" && asks.enrollmentId === enrollmentId && asks.termKey === termKey
    );
  });
}

/** What a family may read of this term now. Null when nothing is shared, such as after it was taken back. */
async function readReport({ db, now, rowId }: { db: SchoolsDb; now: Date; rowId: string }) {
  const row = await db.query.termResults.findFirst({
    where: { id: rowId },
    with: { enrollment: true },
  });

  if (!row?.termKey) {
    return null;
  }

  const { classId, enrollment, enrollmentId, termKey } = row;

  const shown = await db.query.termResults.findMany({
    orderBy: { familySeesAt: "asc" },
    where: {
      classSubjectId: { isNotNull: true },
      enrollmentId,
      familySeesAt: { lte: now },
      termKey,
    },
    with: { classSubject: { columns: { subjectKey: true } } },
  });

  const [first] = shown;

  if (!first?.familySeesAt) {
    return null;
  }

  const subjects = await db.$count(tables.classSubjects, eq(tables.classSubjects.classId, classId));
  const { yearId } = foundRow(await db.query.schoolClasses.findFirst({ where: { id: classId } }));
  const { rules } = await readYear(db, yearId);
  const names = new Map(rules.subjects.map(({ key, name }) => [key, name]));

  const order = rules.subjects.map(({ key }) => key);

  // As the school lists its subjects, since several are often shared at one moment.
  const listed = shown.toSorted(
    (one, other) =>
      order.indexOf(one.classSubject?.subjectKey ?? "") -
      order.indexOf(other.classSubject?.subjectKey ?? ""),
  );

  const lines = listed.flatMap(({ classSubject, comment }) =>
    classSubject && comment
      ? [
          {
            name: names.get(classSubject.subjectKey) ?? {},
            subjectKey: classSubject.subjectKey,
            words: comment,
          },
        ]
      : [],
  );

  return {
    aboutId: enrollment.personId,
    enrollmentId,
    isWhole: shown.length >= subjects,
    lines,
    termKey,
    waitsUntil: new Date(first.familySeesAt.getTime() + WAIT_MS),
  };
}

type Report = NonNullable<Awaited<ReturnType<typeof readReport>>>;

const toAsks = ({ enrollmentId, lines, termKey }: Report): ReportAsks => ({
  enrollmentId,
  kind: "report",
  lines,
  termKey,
});

/** The word went out already: a subject shared since is only added to the page, in every reader's language. */
async function addToReport(
  db: SchoolsDb,
  { messageId, now, report }: { messageId: string; now: Date; report: Report },
): Promise<void> {
  foundRow(
    await db
      .update(tables.schoolMessages)
      .set({ asks: toJson(toAsks(report)), translations: {} })
      .where(eq(tables.schoolMessages.id, messageId))
      .returning({ id: tables.schoolMessages.id }),
  );

  // Every copy went, so what this sends is nothing: it only translates.
  await oweSchoolWork(db, { dueAt: now, kind: "prepareMessage", rowId: messageId });
}

/** Until when it waits for the other subjects. Null once every one is there, or it waited long enough. */
function getNextLook({ isWhole, waitsUntil }: Report, now: Date): Date | null {
  if (isWhole || now >= waitsUntil) {
    return null;
  }

  const tomorrow = new Date(now.getTime() + MS_PER_DAY);
  return tomorrow < waitsUntil ? tomorrow : waitsUntil;
}

/**
 * Tells a family once that a term's report is there, with what teachers wrote. It's read as it's written, so a
 * term taken back meanwhile tells nobody.
 */
export async function tellReport({ rowId, schoolId }: ReportWork): Promise<void> {
  const now = new Date();
  const due = { kind: REPORT_WORK, rowId } as const;
  const asked = { action: "change", area: "messages", audiences: ["staff"] } as const;

  await workInSchool(schoolId, async ({ db, school }) => {
    const report = await readReport({ db, now, rowId });

    if (!report || checkOpen(school, asked) !== "open") {
      await finishSchoolWork(db, due);
      return;
    }

    const lock = `${REPORT_WORK}:${report.enrollmentId}:${report.termKey}`;
    await db.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${lock}, 0))::text`);

    const told = await findReportMessage(db, report);
    const nextLook = told ? null : getNextLook(report, now);

    if (nextLook) {
      await delaySchoolWork(db, { ...due, dueAt: nextLook });
      return;
    }

    if (told) {
      await addToReport(db, { messageId: told.id, now, report });
    } else {
      const { recipients } = await listFamilies(db, [report.aboutId], { whoSee: true });

      await writeMessage({
        db,
        dueAt: now,
        message: {
          aboutId: report.aboutId,
          asks: toAsks(report),
          language: getSchoolLanguage(school),
          senderId: null,
          words: "",
        },
        recipients,
        school,
      });
    }

    await finishSchoolWork(db, due);
  });

  revalidateCacheTags([
    getSchoolTag({ area: "marks", schoolId }),
    getSchoolTag({ area: "messages", schoolId }),
  ]);
}
