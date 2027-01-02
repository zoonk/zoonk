import "server-only";
import { type Filter, eq, foundRow, matching, tables } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { oweReportWords } from "../families/tell-report";
import { oweYearWords } from "../families/tell-year";
import { type Sharing, getFamilyTime, planSharing } from "./plan-sharing";

/** One test's answers, a subject's closed term, or how a whole class ended its year. */
type Shared =
  | { assignmentId: string }
  | { classSubjectId: string; termKey: string }
  | { yearOfClassId: string };

function toRows(shared: Exclude<Shared, { assignmentId: string }>) {
  return (
    "yearOfClassId" in shared
      ? {
          classId: shared.yearOfClassId,
          classSubjectId: { isNull: true },
          termKey: { isNull: true },
        }
      : shared
  ) satisfies Filter<"termResults">;
}

/** When the first of them sees it, and whether somebody's was closed since and nobody shared it yet. */
async function readShown(
  db: SchoolsDb,
  shared: Shared,
): Promise<{ first: Date | null; isWaiting: boolean }> {
  if ("assignmentId" in shared) {
    const { resultsAt } = foundRow(
      await db.query.assignments.findFirst({
        columns: { resultsAt: true },
        where: { id: shared.assignmentId },
      }),
    );

    return { first: resultsAt, isWaiting: resultsAt === null };
  }

  const rows = await db.query.termResults.findMany({
    columns: { studentSeesAt: true },
    orderBy: { studentSeesAt: "asc" },
    where: { ...toRows(shared), closedAt: { isNotNull: true } },
  });

  return {
    first: rows.find(({ studentSeesAt }) => studentSeesAt)?.studentSeesAt ?? null,
    isWaiting: rows.some(({ studentSeesAt }) => studentSeesAt === null),
  };
}

async function writeShownAt(
  db: SchoolsDb,
  { shared, sharing }: { shared: Shared; sharing: Sharing | null },
): Promise<void> {
  if ("assignmentId" in shared) {
    foundRow(
      await db
        .update(tables.assignments)
        .set({ resultsAt: sharing?.studentSeesAt ?? null })
        .where(eq(tables.assignments.id, shared.assignmentId))
        .returning({ id: tables.assignments.id }),
    );

    return;
  }

  await db
    .update(tables.termResults)
    .set({
      familySeesAt: sharing?.familySeesAt ?? null,
      studentSeesAt: sharing?.studentSeesAt ?? null,
    })
    .where(
      matching.termResults({
        ...toRows(shared),
        closedAt: { isNotNull: true },
        // Whoever has an hour keeps it, and a year put right and shared again the one that gave them.
        ...(sharing && { studentSeesAt: { isNull: true } }),
      }),
    );
}

/**
 * The one way results leave a teacher's hands: at the school's calm hour, the student first and the family
 * two hours later. Every page reads the time, and a term's family is told once it came. Pressing twice keeps the first hour.
 */
export async function shareResults({
  db,
  expectedTime,
  now,
  school,
  shared,
}: {
  db: SchoolsDb;
  expectedTime?: string;
  now: Date;
  school: Pick<SchoolFacts, "settings" | "timeZone">;
  shared: Shared;
}): Promise<Sharing> {
  const { first, isWaiting } = await readShown(db, shared);

  // Someone whose results were closed after the others' were shared still gets them at a calm hour.
  const sharing =
    first && !isWaiting
      ? { familySeesAt: getFamilyTime(first), studentSeesAt: first }
      : planSharing({ now, school });

  if (expectedTime && expectedTime !== sharing.studentSeesAt.toISOString()) {
    return refuse("changedMeanwhile");
  }

  await writeShownAt(db, { shared, sharing });

  if (isWaiting && "termKey" in shared) {
    await oweReportWords(db, { ...shared, dueAt: sharing.familySeesAt });
  }

  if (!("assignmentId" in shared)) {
    const rows = await db.query.termResults.findMany({
      columns: { enrollmentId: true },
      where: { ...toRows(shared), familySeesAt: { eq: sharing.familySeesAt } },
    });

    await oweYearWords(db, {
      dueAt: sharing.familySeesAt,
      enrollmentIds: rows.map(({ enrollmentId }) => enrollmentId),
    });
  }

  return sharing;
}

/** Until the first student may have seen it. After that it can only be put right. Answers with what the change did. */
export async function takeBackResults({
  db,
  now,
  shared,
}: {
  db: SchoolsDb;
  now: Date;
  shared: Shared;
}) {
  const { first } = await readShown(db, shared);

  if (first && first <= now) {
    refuse("alreadySeen");
  }

  await writeShownAt(db, { shared, sharing: null });
  return { after: { shared: false }, before: { shared: true }, output: {} };
}
