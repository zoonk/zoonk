import "server-only";
import { isDeepStrictEqual } from "node:util";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { oweYearWords } from "../families/tell-year";
import { toJson } from "../work/to-json";
import {
  endDifferently,
  judgeYear,
  readClosedYears,
  readYearAttendance,
  toClosedYear,
} from "./judge-year";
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
  const shared = await db.query.termResults.findMany({
    where: {
      classSubjectId: { isNull: true },
      enrollmentId: { in: [...enrollmentIds] },
      studentSeesAt: { isNotNull: true },
      termKey: { isNull: true },
    },
  });

  const sharing = planSharing({ now, school });

  for (const { firstSeenAt, id, studentSeesAt } of shared) {
    const wasSeen = studentSeesAt && studentSeesAt <= now;

    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db
      .update(tables.termResults)
      .set({
        ...sharing,
        // What somebody read once can't be taken back while it waits for its new hour.
        firstSeenAt: firstSeenAt ?? (wasSeen ? studentSeesAt : null),
      })
      .where(eq(tables.termResults.id, id))
      .returning({ id: tables.termResults.id })
      .then(foundRow);
  }

  await oweYearWords(db, {
    dueAt: sharing.familySeesAt,
    enrollmentIds: shared.map(({ enrollmentId }) => enrollmentId),
  });
}

type ClosedYear = Awaited<ReturnType<typeof readClosedYears>>[number];

/** Works out the closed years of one class again, and saves the ones that come out another way. */
async function settleClass({
  classId,
  closed,
  mayChangeEnds,
  ...asked
}: {
  classId: string;
  closed: readonly ClosedYear[];
  db: SchoolsDb;
  mayChangeEnds: boolean;
  now: Date;
  school: SchoolFacts;
}): Promise<string[]> {
  const { db } = asked;
  const book = await readMarkBook({ ...asked, classId });
  const attendance = await readYearAttendance({ book, db });

  const changed = closed.flatMap(({ calculated, enrollment, enrollmentId, id }) => {
    const student = book.students.find(({ personId }) => personId === enrollment.personId);
    const next = student && toJson(toClosedYear(judgeYear({ attendance, book, student })));

    if (!next || isDeepStrictEqual(next, calculated)) {
      return [];
    }

    return mayChangeEnds || !endDifferently(next, calculated)
      ? [{ calculated: next, enrollmentId, id }]
      : refuse("someoneAbove");
  });

  for (const { calculated, id } of changed) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db
      .update(tables.termResults)
      .set({ calculated })
      .where(eq(tables.termResults.id, id))
      .returning({ id: tables.termResults.id })
      .then(foundRow);
  }

  return changed.map(({ enrollmentId }) => enrollmentId);
}

/**
 * After an attendance changed: the days somebody missed may have decided a year that's closed already. Whether
 * they passed is for whoever closes a year to change, so anyone else is refused.
 */
export async function settleAttendance({
  classId,
  enrollmentIds,
  ...asked
}: {
  classId: string;
  db: SchoolsDb;
  enrollmentIds: readonly string[];
  mayChangeEnds: boolean;
  now: Date;
  school: SchoolFacts;
}): Promise<void> {
  const closed = await asked.db.query.termResults.findMany({
    where: {
      classSubjectId: { isNull: true },
      closedAt: { isNotNull: true },
      enrollment: {
        person: { enrollments: { id: { in: [...enrollmentIds] } } },
        schoolClass: { year: { classes: { id: classId } } },
      },
      termKey: { isNull: true },
    },
    with: {
      enrollment: {
        columns: { personId: true },
        with: { schoolClass: { columns: { yearId: true } } },
      },
    },
  });

  const [first] = closed;

  if (first) {
    await settleYear({
      ...asked,
      personIds: [...new Set(closed.map(({ enrollment }) => enrollment.personId))],
      yearId: first.enrollment.schoolClass.yearId,
    });
  }
}

/**
 * After a mark moved in a closed term, or an attendance did: whoever's year was closed already has it worked out again, in
 * whichever class closed it. A year that comes out the same is left alone, and what people decided stays.
 */
export async function settleYear({
  mayChangeEnds = true,
  personIds,
  yearId,
  ...asked
}: {
  db: SchoolsDb;
  mayChangeEnds?: boolean;
  now: Date;
  personIds: readonly string[];
  school: SchoolFacts;
  yearId: string;
}): Promise<void> {
  const { db, now, school } = asked;
  const ids = [...personIds];

  await db.execute(sql`
    SELECT id FROM school_classes WHERE year_id = ${yearId}::uuid AND id IN (
      SELECT class_id FROM enrollments WHERE person_id = ANY (${sql.param(ids)}::uuid[])
    ) ORDER BY id FOR UPDATE`);

  const closed = await readClosedYears(db, { personIds, yearId });
  const enrollmentIds: string[] = [];

  for (const [classId, own] of Map.groupBy(closed, (one) => one.classId)) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    enrollmentIds.push(...(await settleClass({ ...asked, classId, closed: own, mayChangeEnds })));
  }

  await shareYearAgain({ db, enrollmentIds, now, school });
}
