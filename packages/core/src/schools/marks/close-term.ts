import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { isMarked, toNumber } from "../places/scale-values";
import { toJson } from "../work/to-json";
import { findCellScale } from "./book-cell";
import { writeBroughtMark } from "./brought-marks";
import { changeClosed, toClosedTerm, whySchema } from "./change-closed";
import { findTerm, holdSubject, isTermClosed, saveResult } from "./hold-subject";
import { listOpenTests } from "./open-tests";
import { type MarkBook } from "./read-mark-book";
import {
  findMark,
  fitTyped,
  isMarkClosed,
  isYearClosed,
  markToSaveSchema,
  toHistoryMark,
  writeMarks,
} from "./save-marks";
import { seeGrades } from "./see-grades";
import { settleYear } from "./settle-year";
import { shareResults, takeBackResults } from "./share-results";
import { isTermEnding } from "./term-days";
import { givenMarkSchema, isSameMark, toTypedMark, typedMarkSchema } from "./typed-mark";

const ofTerm = z.strictObject({ classSubjectId: uuidSchema(), termKey: z.string() });

type Place = { subjectKey: string; termKey: string };

/** Whose term this class still has to close. Somebody who came after the others' was closed is one. */
function listOpen(book: MarkBook, place: Place) {
  return book.students
    .map((student) => ({ student, term: book.termOf(student.personId, place) }))
    .filter(({ term }) => term.isOurs && term.where === "here" && !term.closedAt);
}

/**
 * Ends a term for one subject: each result is written down with all it was made from, and from then on only
 * someone above the teacher changes a mark in it. Nobody's blank is closed as a zero, so whoever owes one is
 * settled first, and so is whoever is in the middle of a test.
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

    const open = listOpen(book, place);

    if (open.length === 0 && isTermClosed({ book, ...place })) {
      return refuse("termClosed");
    }

    const openTests = await listOpenTests({ book, db, now, ...place });

    if (openTests.length > 0) {
      return refuse("testOpen");
    }

    // Who still owes a mark, or a report where the report is all there is.
    const isOwing = open.some(
      ({ student: { hasLeft, scale }, term: { comment, missing } }) =>
        !hasLeft && (missing > 0 || (scale?.kind === "comment" && comment === null)),
    );

    if (isOwing) {
      return refuse("missing");
    }

    for (const { term: own } of open) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await saveResult(db, {
        classId: book.classId,
        data: { calculated: toClosedTerm(own), closedAt: now },
        place: { classSubjectId, enrollmentId: own.enrollmentId, termKey },
      });
    }

    return {
      after: { closed: true, term: Object.values(term.name)[0] ?? termKey },
      before: { closed: false, term: Object.values(term.name)[0] ?? termKey },
      output: {},
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/**
 * A mark in a term that's closed: another one, or none that counts, and never a blank. It takes someone above
 * the teacher, a reason and a second step, and both values stay in the history.
 */
export const changeClosedMark = defineSchoolChange({
  alsoChanges: ["results"],
  area: "marks",
  input: ofTerm
    .omit({ termKey: true })
    .extend({ mark: markToSaveSchema.extend({ typed: givenMarkSchema }), why: whySchema }),
  name: "changeClosedMark",
  needsSecondStep: () => true,
  output: z.object({}),
  run: async ({ actor, db, may, now, school, target }, { classSubjectId, mark: sent, why }) => {
    if (!may("see", "results")) {
      return refuse("someoneAbove");
    }

    const held = await holdSubject({ classId: target.classId, classSubjectId, db, now, school });
    const { book, read, subjectKey } = held;
    const { column, placeId, student, was } = findMark(book, sent);

    if (!(await isMarkClosed({ book, column, db, student, subjectKey }))) {
      return refuse("notClosed");
    }

    const before = toTypedMark(
      await db.query.marks.findFirst({ where: { columnId: column.id, enrollmentId: placeId } }),
    );

    if (!isSameMark(before, was)) {
      return refuse("changedMeanwhile");
    }

    const term = book.termOf(student.personId, { subjectKey, termKey: column.termKey });
    const earnedIn = column.isRecovery ? student : term;
    const scale = findCellScale(book.rules, earnedIn, column);
    const typed = fitTyped(scale, sent.typed);
    const place = { column, enrollmentId: student.enrollmentId, scale };
    const { classId } = book;
    const marks = [{ columnId: column.id, placeId, typed }];
    await writeMarks({ actorId: actor.personId, classId, db, marks, now });

    const after = await read();
    const next = after.livePartOf(student.enrollmentId, column.id);

    if (column.isRecovery) {
      await settleYear({ db, now, personIds: [student.personId], school, yearId: book.year.id });
    }

    const settled =
      next && !column.isRecovery
        ? await changeClosed({
            book,
            changes: [{ next, student }],
            column,
            db,
            now,
            school,
            subjectKey,
            who: { mayChangeClosed: true, why },
          })
        : {};

    return {
      after: { ...settled, marks: [toHistoryMark(place, typed)], why },
      before: { marks: [toHistoryMark(place, before)] },
      output: {},
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
  whenChanged: {
    ask: ({ classSubjectId }) => ({ classSubjectId }),
    reason: "changedMeanwhile",
    see: seeGrades,
  },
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
    if (await isYearClosed({ book, db, personIds: [student.personId] })) {
      return refuse("termClosed");
    }

    const typed = fitTyped(student.scale, sent);

    const { brought } = foundRow(
      await db.query.enrollments.findFirst({ where: { id: enrollmentId } }),
    );

    const value = typed.is === "mark" ? typed.value : null;

    foundRow(
      await db
        .update(tables.enrollments)
        .set({ brought: toJson(writeBroughtMark(brought, { ...place, value })) })
        .where(eq(tables.enrollments.id, enrollmentId))
        .returning({ id: tables.enrollments.id }),
    );

    const after =
      value !== null && isMarked(student.scale) ? toNumber({ scale: student.scale, value }) : null;

    return {
      after: { enrollmentId, value: after },
      before: { enrollmentId, value: before },
      output: {},
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
