import "server-only";
import { isDeepStrictEqual } from "node:util";
import { matching, tables } from "@zoonk/db";
import { type SchoolFields, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { type Changer, changeClosed, isSamePart } from "./change-closed";
import { type Contribution } from "./closed-term";
import { holdSubject } from "./hold-subject";
import { type BookColumn } from "./mark-columns";
import { type BookStudent, type MarkBook, readMarkBook } from "./read-mark-book";

type Asked = { assignmentId: string; db: SchoolsDb; now: Date; school: SchoolFacts };

/** What a test gave a student in a term that's closed, beside what it says now. */
type ClosedPart = {
  closedAt: Date;
  /** What the closed term has. Null when they didn't owe it. */
  counted: Contribution | null;
  live: Contribution | null;
  student: BookStudent;
};

function listClosedParts(
  { book, column, subjectKey }: { book: MarkBook; column: BookColumn; subjectKey: string },
  live = book,
): ClosedPart[] {
  return book.students.flatMap((student) => {
    const { enrollmentId, personId } = student;
    const term = book.termOf(personId, { subjectKey, termKey: column.termKey });

    return term.closedAt
      ? [
          {
            closedAt: term.closedAt,
            counted: term.parts.find(({ columnId }) => columnId === column.id) ?? null,
            live: live.livePartOf(enrollmentId, column.id),
            student,
          },
        ]
      : [];
  });
}

/**
 * Called before a change to a test's answers. In an open term its marks are read from the work, and there's
 * nothing to do. What `settle` finds moved in a closed one, once the change is made, goes through
 * `changeClosed`. A score that came in after the term closed was never in it, so changing it moves nothing.
 */
export async function holdClosedTest({ assignmentId, ...asked }: Asked): Promise<{
  /** Somebody's closed term holds this test. */
  isClosed: boolean;
  /** Puts in what came in after one student's term closed, over whatever a person wrote there. */
  count: (enrollmentId: string, who: Changer) => Promise<SchoolFields>;
  settle: (who: Changer) => Promise<SchoolFields>;
}> {
  const nothing = {
    count: async () => refuse("nothingLate"),
    isClosed: false,
    settle: async () => ({}),
  };

  const saved = await asked.db.query.markColumns.findFirst({
    where: { assignmentId, key: assignmentId },
  });

  if (!saved) {
    return nothing;
  }

  const { classId, classSubjectId } = saved;
  const { book, read, subjectKey } = await holdSubject({ classId, classSubjectId, ...asked });
  const column = book.columns.find(({ id }) => id === saved.id);
  const before = column ? listClosedParts({ book, column, subjectKey }) : [];

  if (!column || before.length === 0) {
    return nothing;
  }

  const counted = new Set(
    before.flatMap((part) =>
      isSamePart(part.counted, part.live) ? [part.student.enrollmentId] : [],
    ),
  );

  return {
    count: async (enrollmentId, who) => {
      const late = await listCameAfter({ assignmentId, ...asked });
      const placeId = book.partOf(enrollmentId, column.id)?.enrollmentId;

      if (!late.has(enrollmentId) || !placeId) {
        return refuse("nothingLate");
      }

      await asked.db
        .delete(tables.marks)
        .where(matching.marks({ columnId: column.id, enrollmentId: placeId }));

      const parts = listClosedParts({ book, column, subjectKey }, await read());

      const changes = parts.flatMap(({ live, student }) =>
        live && student.enrollmentId === enrollmentId ? [{ next: live, student }] : [],
      );

      return changeClosed({ ...asked, book, changes, column, subjectKey, who });
    },
    isClosed: before.some((part) => part.counted !== null),
    settle: async (who) => {
      const after = listClosedParts({ book, column, subjectKey }, await read());

      const changes = after.flatMap(({ counted: was, live, student }) =>
        live && counted.has(student.enrollmentId) && !isSamePart(was, live)
          ? [{ next: live, student }]
          : [],
      );

      return changeClosed({ ...asked, book, changes, column, subjectKey, who });
    },
  };
}

/** Asked first, since a test's page is mostly opened while its term is open, and a whole book is a lot to read. */
async function isClosedForSomebody(
  db: SchoolsDb,
  {
    classId,
    classSubject: { subjectKey },
    termKey,
  }: { classId: string; classSubject: { subjectKey: string }; termKey: string },
): Promise<boolean> {
  const closed = await db.query.termResults.findFirst({
    columns: { id: true },
    where: {
      classSubject: { subjectKey },
      closedAt: { isNotNull: true },
      enrollment: { person: { enrollments: { classId } } },
      termKey,
    },
  });

  return closed !== undefined;
}

/**
 * Whose score came in after their term closed and isn't in it: cards that reached us late, a sheet read
 * after, a second try, more time. It stays out by itself until somebody above counts it. A mark a person
 * wrote stands, unless the work came after both it and the closing.
 */
export async function listCameAfter({ assignmentId, ...asked }: Asked): Promise<Set<string>> {
  const { db } = asked;

  const saved = await db.query.markColumns.findFirst({
    where: { assignmentId, key: assignmentId },
    with: { classSubject: { columns: { subjectKey: true } } },
  });

  if (!saved || !(await isClosedForSomebody(db, saved))) {
    return new Set();
  }

  const { classId, classSubjectId, id: columnId } = saved;
  const book = await readMarkBook({ ...asked, classId, classSubjectIds: [classSubjectId] });
  const [subject] = book.subjects;
  const column = book.columns.find(({ id }) => id === columnId);
  const parts = column && subject ? listClosedParts({ book, column, subjectKey: subject.key }) : [];

  if (parts.length === 0) {
    return new Set();
  }

  const works = await db.query.works.findMany({ where: { assignmentId } });
  const marks = await db.query.marks.findMany({ where: { columnId } });

  return new Set(
    parts.flatMap(({ closedAt, counted, live, student: { enrollmentId } }) => {
      const says = live && book.workOf(live);

      if (says?.is !== "scored") {
        return [];
      }

      const { outOf, points } = says;
      const typed = marks.find((mark) => mark.enrollmentId === live?.enrollmentId);

      const isNewer = works.some(
        (work) =>
          work.enrollmentId === live?.enrollmentId &&
          work.finishedAt !== null &&
          work.finishedAt > closedAt &&
          (!typed || work.finishedAt > typed.createdAt),
      );

      const isIn = counted?.cell.isTyped
        ? !isNewer
        : isDeepStrictEqual(counted?.cell.from ?? null, { outOf, points });

      return isIn ? [] : [enrollmentId];
    }),
  );
}
