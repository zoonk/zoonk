import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type SchoolFields, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { NOT_OWED } from "./cell";
import { closeAgain } from "./close-again";
import { holdSubject } from "./hold-subject";
import { type BookStudent } from "./read-mark-book";
import { settleYear } from "./settle-year";

/** The column a test fills by itself. Null when it counts for nothing. */
function findColumn(db: SchoolsDb, assignmentId: string) {
  return db.markColumn.findFirst({ where: { assignmentId, key: assignmentId } });
}

/** Whether what a test gave is already in a closed term, held until the change is saved so nobody closes it meanwhile. */
export async function isInClosedTerm(db: SchoolsDb, assignmentId: string): Promise<boolean> {
  const column = await findColumn(db, assignmentId);

  if (!column) {
    return false;
  }

  const { classSubjectId, termKey } = column;

  await db.$queryRaw`SELECT id FROM class_subjects WHERE id = ${classSubjectId}::uuid FOR UPDATE`;

  const closed = await db.termResult.count({
    where: { classSubjectId, closedAt: { not: null }, termKey },
  });

  return closed > 0;
}

/**
 * Called once a test's scores changed, in the same transaction. In an open term there's nothing to do: its
 * marks are read from the work. In a closed one, whoever's mark moved needs someone above the teacher, a
 * reason and a second step, or none of it is saved. Then their term and their year are worked out again.
 */
export async function settleClosedTest({
  assignmentId,
  db,
  enrollmentIds = null,
  now,
  school,
  wasWaiting = false,
  who,
}: {
  assignmentId: string;
  db: SchoolsDb;
  /** Whose work it touched. Null for everyone who took it. */
  enrollmentIds?: readonly string[] | null;
  now: Date;
  school: SchoolFacts;
  /** The answer waited for a teacher before this too, so it was in nobody's mark yet. */
  wasWaiting?: boolean;
  /** Null for what someone above already allowed, such as more time. */
  who: { mayChangeClosed: boolean; why: string | undefined } | null;
}): Promise<SchoolFields> {
  const saved = await findColumn(db, assignmentId);

  if (!saved) {
    return {};
  }

  const { classId, classSubjectId } = saved;
  const { book, subjectKey } = await holdSubject({ classId, classSubjectId, db, now, school });
  const column = book.columns.find(({ id }) => id === saved.id);

  if (!column) {
    return {};
  }

  const place = { subjectKey, termKey: column.termKey };

  const touched = book.students.filter(
    ({ enrollmentId }) =>
      (enrollmentIds?.includes(enrollmentId) ?? true) &&
      book.savedOf({ enrollmentId, ...place })?.closedAt,
  );

  /** Something of theirs now waits to be read, and the closed mark stays until it is. */
  const isWaiting = ({ enrollmentId }: BookStudent) =>
    book.liveCellOf(enrollmentId, column.id)?.state === "toCheck";

  const moved = touched.filter((student) => {
    const { enrollmentId } = student;

    const before = book.cellOf(enrollmentId, column.id) ?? NOT_OWED;
    const live = book.liveCellOf(enrollmentId, column.id) ?? NOT_OWED;

    return (
      !isWaiting(student) &&
      !isDeepStrictEqual([before.from, before.value], [live.from, live.value])
    );
  });

  const startsWaiting = !wasWaiting && touched.some((student) => isWaiting(student));

  if (moved.length === 0 && !startsWaiting) {
    return {};
  }

  if (who && !who.mayChangeClosed) {
    return refuse("someoneAbove");
  }

  if (who && !who.why) {
    return refuse("whyNeeded");
  }

  const lines: string[] = [];

  for (const student of moved) {
    const before = book.termOf(student.personId, place).value;

    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    const after = await closeAgain({ book, column, db, student, ...place });
    lines.push(`${student.name.full} ${before ?? "–"} → ${after ?? "–"}`);
  }

  await settleYear({ classId, db, now, personIds: moved.map(({ personId }) => personId), school });

  return {
    ...(lines.length > 0 && { moved: lines.join(", ") }),
    ...(who?.why && { why: who.why }),
  };
}
