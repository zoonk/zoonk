import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { oweYearWords } from "../families/tell-year";
import { toJson } from "../work/to-json";
import { judgeYear, readYearAttendance, toClosedYear } from "./judge-year";
import { planSharing } from "./plan-sharing";
import { readMarkBook } from "./read-mark-book";

/** A year that changed after it was shared goes out again: at the next calm hour, the student first. */
export async function shareYearAgain({
  db,
  enrollmentIds,
  now,
  school,
}: {
  db: SchoolsDb;
  enrollmentIds: readonly string[];
  now: Date;
  school: Pick<SchoolFacts, "settings" | "timeZone">;
}): Promise<void> {
  const shared = await db.termResult.findMany({
    where: {
      classSubjectId: null,
      enrollmentId: { in: [...enrollmentIds] },
      studentSeesAt: { not: null },
      termKey: null,
    },
  });

  const sharing = planSharing({ now, school });

  for (const { firstSeenAt, id, studentSeesAt } of shared) {
    const wasSeen = studentSeesAt && studentSeesAt <= now;

    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db.termResult.update({
      data: {
        ...sharing,
        // What somebody read once can't be taken back while it waits for its new hour.
        firstSeenAt: firstSeenAt ?? (wasSeen ? studentSeesAt : null),
      },
      where: { id },
    });
  }

  await oweYearWords(db, {
    dueAt: sharing.familySeesAt,
    enrollmentIds: shared.map(({ enrollmentId }) => enrollmentId),
  });
}

/**
 * After a mark moved in a closed term: whoever's year was closed already has it worked out again. A year
 * that comes out the same is left alone.
 */
export async function settleYear({
  classId,
  db,
  now,
  personIds,
  school,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  personIds: readonly string[];
  school: SchoolFacts;
}): Promise<void> {
  await db.$queryRaw`SELECT id FROM school_classes WHERE id = ${classId}::uuid FOR UPDATE`;

  const closed = await db.termResult.findMany({
    where: {
      classId,
      classSubjectId: null,
      closedAt: { not: null },
      enrollment: { personId: { in: [...personIds] } },
      termKey: null,
    },
  });

  if (closed.length === 0) {
    return;
  }

  const book = await readMarkBook({ classId, db, now, school });
  const attendance = await readYearAttendance({ book, db });

  const changed = closed.flatMap(({ calculated, enrollmentId, id }) => {
    const student = book.students.find((one) => one.enrollmentId === enrollmentId);
    const next = student && toJson(toClosedYear(judgeYear({ attendance, book, student })));

    return next && !isDeepStrictEqual(next, calculated)
      ? [{ calculated: next, enrollmentId, id }]
      : [];
  });

  for (const { calculated, id } of changed) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db.termResult.update({ data: { calculated }, where: { id } });
  }

  await shareYearAgain({
    db,
    enrollmentIds: changed.map(({ enrollmentId }) => enrollmentId),
    now,
    school,
  });
}
