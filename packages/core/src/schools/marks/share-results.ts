import "server-only";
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
  return "yearOfClassId" in shared
    ? { classId: shared.yearOfClassId, classSubjectId: null, termKey: null }
    : shared;
}

async function readShownAt(db: SchoolsDb, shared: Shared): Promise<Date | null> {
  if ("assignmentId" in shared) {
    const { resultsAt } = await db.assignment.findUniqueOrThrow({
      select: { resultsAt: true },
      where: { id: shared.assignmentId },
    });

    return resultsAt;
  }

  const first = await db.termResult.findFirst({
    orderBy: { studentSeesAt: "asc" },
    select: { studentSeesAt: true },
    where: { ...toRows(shared), studentSeesAt: { not: null } },
  });

  return first?.studentSeesAt ?? null;
}

async function writeShownAt(
  db: SchoolsDb,
  { shared, sharing }: { shared: Shared; sharing: Sharing | null },
): Promise<void> {
  if ("assignmentId" in shared) {
    await db.assignment.update({
      data: { resultsAt: sharing?.studentSeesAt ?? null },
      where: { id: shared.assignmentId },
    });

    return;
  }

  await db.termResult.updateMany({
    data: {
      familySeesAt: sharing?.familySeesAt ?? null,
      studentSeesAt: sharing?.studentSeesAt ?? null,
    },
    where: {
      ...toRows(shared),
      closedAt: { not: null },
      // Whoever's year was put right and shared again keeps the hour that gave them.
      ...("yearOfClassId" in shared && sharing && { studentSeesAt: null }),
    },
  });
}

/**
 * The one way results leave a teacher's hands: at the school's calm hour, the student first and the family
 * two hours later. Every page reads the time, and a term's family is told once it came. Pressing twice keeps the first hour.
 */
export async function shareResults({
  db,
  now,
  school,
  shared,
}: {
  db: SchoolsDb;
  now: Date;
  school: Pick<SchoolFacts, "settings" | "timeZone">;
  shared: Shared;
}): Promise<Sharing> {
  const earlier = await readShownAt(db, shared);

  // Someone whose year was closed after the others' was shared still gets it at a calm hour.
  const sharing =
    earlier && !("yearOfClassId" in shared)
      ? { familySeesAt: getFamilyTime(earlier), studentSeesAt: earlier }
      : planSharing({ now, school });

  await writeShownAt(db, { shared, sharing });

  if (!earlier && "termKey" in shared) {
    await oweReportWords(db, { ...shared, dueAt: sharing.familySeesAt });
  }

  if (!("assignmentId" in shared)) {
    const rows = await db.termResult.findMany({
      select: { enrollmentId: true },
      where: { ...toRows(shared), familySeesAt: sharing.familySeesAt },
    });

    await oweYearWords(db, {
      dueAt: sharing.familySeesAt,
      enrollmentIds: rows.map(({ enrollmentId }) => enrollmentId),
    });
  }

  return sharing;
}

/** Until the first student may have seen it. After that it can only be put right. */
export async function takeBackResults({
  db,
  now,
  shared,
}: {
  db: SchoolsDb;
  now: Date;
  shared: Shared;
}): Promise<void> {
  const shownAt = await readShownAt(db, shared);

  if (shownAt && shownAt <= now) {
    refuse("alreadySeen");
  }

  await writeShownAt(db, { shared, sharing: null });
}
