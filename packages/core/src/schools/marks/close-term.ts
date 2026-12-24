import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { isMarked, toNumber } from "../places/scale-values";
import { toJson } from "../work/to-json";
import { writeBroughtMark } from "./brought-marks";
import { addUpCells } from "./cell";
import { findTerm, holdSubject, isTermClosed, saveResult } from "./hold-subject";
import { type BookStudent, type MarkBook } from "./read-mark-book";
import {
  findMark,
  fitTyped,
  isMarkClosed,
  isYearClosed,
  markToSaveSchema,
  sayTyped,
  writeMarks,
} from "./save-marks";
import { shareResults, takeBackResults } from "./share-results";
import { isTermEnding } from "./term-days";
import { isSameMark, toTypedMark, typedMarkSchema } from "./typed-mark";

const MAX_WHY = 300;
const ofTerm = z.strictObject({ classSubjectId: uuidSchema(), termKey: z.string() });

type Place = { subjectKey: string; termKey: string };

/** Who still owes a mark, or a report where the report is all there is. */
function listOwing(book: MarkBook, place: Place): BookStudent[] {
  return book.students.filter(({ hasLeft, personId, scale }) => {
    const { comment, isOurs, missing, where } = book.termOf(personId, place);
    const owesWords = scale?.kind === "comment" && comment === null;
    return !hasLeft && isOurs && where === "here" && (missing > 0 || owesWords);
  });
}

/**
 * Ends a term for one subject: each result is written down as it stands, and from then on only someone above
 * the teacher changes a mark in it. Nobody's blank is closed as a zero, so whoever owes one is settled first.
 */
export const closeTerm = defineSchoolChange({
  area: "marks",
  input: ofTerm,
  name: "closeTerm",
  output: z.object({}),
  run: async ({ db, now, school, target }, { classSubjectId, termKey }) => {
    const { classId } = target;
    const { book, subjectKey } = await holdSubject({ classId, classSubjectId, db, now, school });
    const term = findTerm(book, termKey);
    const place = { subjectKey, termKey };

    if (!isTermEnding({ term, today: book.today })) {
      return refuse("notYet");
    }

    if (isTermClosed({ book, ...place })) {
      return refuse("termClosed");
    }

    if (listOwing(book, place).length > 0) {
      return refuse("missing");
    }

    for (const { enrollmentId, personId } of book.students) {
      const { isOurs, value, where } = book.termOf(personId, place);

      if (isOurs && where === "here") {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await saveResult(db, {
          classId: book.classId,
          data: { calculated: { value }, closedAt: now },
          place: { classSubjectId, enrollmentId, termKey },
        });
      }
    }

    return {
      after: { closed: true, term: Object.values(term.name)[0] ?? termKey },
      before: { closed: false, term: Object.values(term.name)[0] ?? termKey },
      output: {},
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/** Works a closed term out again for one student, on the marks as they are now. */
async function closeAgain({
  book,
  classSubjectId,
  db,
  student: { enrollmentId, personId, scale },
  ...place
}: Place & {
  book: MarkBook;
  classSubjectId: string;
  db: SchoolsDb;
  student: BookStudent;
}): Promise<number | null> {
  const { parts } = book.termOf(personId, place);

  const { value } = addUpCells({
    cells: parts.map(({ cell, column }) => ({ cell, weight: column.weight })),
    scale,
  });

  await saveResult(db, {
    classId: book.classId,
    data: { calculated: { value } },
    place: { classSubjectId, enrollmentId, termKey: place.termKey },
  });

  return value;
}

/**
 * A mark in a term that's closed. It takes someone above the teacher, a reason and a second step, and both
 * values stay in the history.
 */
export const changeClosedMark = defineSchoolChange({
  alsoChanges: ["results"],
  area: "marks",
  input: ofTerm
    .omit({ termKey: true })
    .extend({ mark: markToSaveSchema, why: z.string().trim().min(1).max(MAX_WHY) }),
  name: "changeClosedMark",
  needsSecondStep: () => true,
  output: z.object({}),
  run: async ({ actor, db, may, now, school, target }, { classSubjectId, mark: sent, why }) => {
    if (!may("see", "results")) {
      return refuse("someoneAbove");
    }

    const held = await holdSubject({ classId: target.classId, classSubjectId, db, now, school });
    const { book, read, subjectKey } = held;
    const { column, student, was } = findMark(book, sent);

    if (!(await isMarkClosed({ book, column, db, subjectKey }))) {
      return refuse("notClosed");
    }

    const before = toTypedMark(
      await db.mark.findUnique({
        where: { columnEnrollment: { columnId: column.id, enrollmentId: student.enrollmentId } },
      }),
    );

    if (!isSameMark(before, was)) {
      return refuse("changedMeanwhile");
    }

    const typed = fitTyped(student.scale, sent.typed);
    const { classId } = book;
    await writeMarks({ actorId: actor.personId, classId, db, marks: [{ ...sent, typed }] });

    const place = { subjectKey, termKey: column.termKey };
    const old = book.termOf(student.personId, place).value;

    const result = column.isRecovery
      ? old
      : await closeAgain({ book: await read(), classSubjectId, db, student, ...place });

    return {
      after: { result, student: student.name.full, value: sayTyped(student.scale, typed), why },
      before: { result: old, value: sayTyped(student.scale, before) },
      output: {},
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

const sharingSchema = z.object({ studentSeesAt: z.iso.datetime() });

/** A closed term's results go to students at the school's calm hour, and to families after them. */
export const shareTerm = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "marks",
  input: ofTerm,
  name: "shareTerm",
  output: sharingSchema,
  run: async ({ db, now, school, target }, { classSubjectId, termKey }) => {
    const { classId } = target;
    const { book, subjectKey } = await holdSubject({ classId, classSubjectId, db, now, school });
    findTerm(book, termKey);

    if (!isTermClosed({ book, subjectKey, termKey })) {
      return refuse("notClosed");
    }

    const { studentSeesAt } = await shareResults({
      db,
      now,
      school,
      shared: { classSubjectId, termKey },
    });

    const at = studentSeesAt.toISOString();
    return { after: { studentSeesAt: at }, before: null, output: { studentSeesAt: at } };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

export const takeBackTerm = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "marks",
  input: ofTerm,
  name: "takeBackTerm",
  output: z.object({}),
  run: async ({ db, now }, shared) => {
    await takeBackResults({ db, now, shared });
    return { after: { shared: false }, before: { shared: true }, output: {} };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/** A result from the school a student came from, for a term that ended before they were here. */
export const saveBroughtResult = defineSchoolChange({
  alsoChanges: ["results"],
  area: "marks",
  input: ofTerm.extend({ enrollmentId: uuidSchema(), typed: typedMarkSchema }),
  name: "saveBroughtResult",
  output: z.object({}),
  run: async (
    { db, now, school, target },
    { classSubjectId, enrollmentId, termKey, typed: sent },
  ) => {
    const { classId } = target;
    const { book, subjectKey } = await holdSubject({ classId, classSubjectId, db, now, school });
    const place = { subjectKey, termKey };
    findTerm(book, termKey);

    const student =
      book.students.find((one) => one.enrollmentId === enrollmentId) ?? refuse("notFound");

    const { value: before, where } = book.termOf(student.personId, place);

    if (where === "here" || sent.is === "excused") {
      return refuse("wereHere");
    }

    // How they ended the year was worked out with it.
    if (await isYearClosed(db, book)) {
      return refuse("termClosed");
    }

    const typed = fitTyped(student.scale, sent);
    const { brought } = await db.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } });
    const value = typed.is === "mark" ? typed.value : null;

    await db.enrollment.update({
      data: { brought: toJson(writeBroughtMark(brought, { ...place, value })) },
      where: { id: enrollmentId },
    });

    const after =
      value !== null && isMarked(student.scale) ? toNumber({ scale: student.scale, value }) : null;

    return {
      after: { student: student.name.full, value: after },
      before: { student: student.name.full, value: before },
      output: {},
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
