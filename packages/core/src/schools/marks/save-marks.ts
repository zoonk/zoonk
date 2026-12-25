import "server-only";
import { matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type Scale } from "../places/place-schema";
import { findCellScale } from "./book-cell";
import { holdSubject } from "./hold-subject";
import { readClosedYears } from "./judge-year";
import { type BookColumn } from "./mark-columns";
import { type BookStudent, type MarkBook } from "./read-mark-book";
import { type TypedMark, fitMark, isSameMark, toTypedMark, typedMarkSchema } from "./typed-mark";
import { endAskedWork } from "./work-columns";

/** Sixty students and more columns than anyone pastes at once. */
const MOST_AT_ONCE = 1200;

export const markToSaveSchema = z
  .strictObject({
    columnId: uuidSchema(),
    enrollmentId: uuidSchema(),
    typed: typedMarkSchema,
    /** What was there when they typed, so nobody writes over a mark they never saw. */
    was: typedMarkSchema,
  })
  .meta({ id: "MarkToSave" });

type MarkToSave = z.output<typeof markToSaveSchema>;

type Found = MarkToSave & {
  column: BookColumn;
  /** Which of their stays in the class it's written on. */
  placeId: string;
  student: BookStudent;
};

export function findMark(book: MarkBook, mark: MarkToSave): Found {
  const column = book.columns.find(({ id }) => id === mark.columnId);
  const student = book.students.find(({ enrollmentId }) => enrollmentId === mark.enrollmentId);
  const part = book.partOf(mark.enrollmentId, mark.columnId);

  return column && student && part
    ? { ...mark, column, placeId: part.enrollmentId, student }
    : refuse("notFound");
}

/** Whether somebody already wrote down how these students ended the year, in whichever class. */
export async function isYearClosed({
  book,
  db,
  personIds,
}: {
  book: MarkBook;
  db: SchoolsDb;
  personIds: readonly string[];
}): Promise<boolean> {
  const closed = await readClosedYears(db, { personIds, yearId: book.year.id });
  return closed.length > 0;
}

/** Whether a mark's term, or the year for a second exam, was already closed for its student. */
export async function isMarkClosed({
  book,
  column: { isRecovery, termKey },
  db,
  student: { personId },
  subjectKey,
}: Pick<Found, "column" | "student"> & {
  book: MarkBook;
  db: SchoolsDb;
  subjectKey: string;
}): Promise<boolean> {
  return isRecovery
    ? isYearClosed({ book, db, personIds: [personId] })
    : book.termOf(personId, { subjectKey, termKey }).closedAt !== null;
}

/** On this scale, or refused: no screen offers a mark the scale can't hold. */
export function fitTyped(scale: Scale | null, typed: TypedMark): TypedMark {
  if (typed.is !== "mark") {
    return typed;
  }

  const value = fitMark({ scale, value: typed.value });
  return value === null ? refuse("notOnScale") : { is: "mark", value };
}

/** As the history shows it: 7.5, the level's own words, or a dash for one that doesn't count. */
export function sayTyped(scale: Scale | null, typed: TypedMark): number | string {
  if (typed.is !== "mark") {
    return typed.is === "excused" ? "–" : "";
  }

  const level =
    scale?.kind === "levels" ? scale.levels.find(({ key }) => key === typed.value) : undefined;

  return (level && Object.values(level.label)[0]) ?? typed.value;
}

export async function writeMarks({
  actorId,
  classId,
  db,
  marks,
  now,
}: {
  actorId: string;
  classId: string;
  db: SchoolsDb;
  marks: readonly Pick<Found, "columnId" | "placeId" | "typed">[];
  now: Date;
}): Promise<void> {
  const places = marks.map(({ columnId, placeId }) => ({ columnId, enrollmentId: placeId }));
  await db.delete(tables.marks).where(matching.marks({ OR: places }));

  const rows = marks.flatMap(({ columnId, placeId, typed }) =>
    typed.is === "blank"
      ? []
      : [
          {
            changedById: actorId,
            classId,
            columnId,
            createdAt: now,
            enrollmentId: placeId,
            isExcused: typed.is === "excused",
            level: typed.is === "mark" && typeof typed.value === "string" ? typed.value : null,
            number: typed.is === "mark" && typeof typed.value === "number" ? typed.value : null,
          },
        ],
  );

  if (rows.length > 0) {
    await db.insert(tables.marks).values(rows);
  }
}

/** One mark typed, or a whole column pasted. A mark somebody else changed meanwhile stays theirs. */
export const saveMarks = defineSchoolChange({
  alsoChanges: ["learning", "work"],
  area: "marks",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    marks: z.array(markToSaveSchema).min(1).max(MOST_AT_ONCE),
  }),
  name: "saveMarks",
  output: z.object({
    /** Changed by somebody else since, and left as they are. */
    changedMeanwhile: z.array(z.object({ columnId: z.string(), enrollmentId: z.string() })),
  }),
  run: async ({ actor, db, now, school, target }, { classSubjectId, marks }) => {
    const held = await holdSubject({ classId: target.classId, classSubjectId, db, now, school });
    const { book, subjectKey } = held;
    const found = marks.map((mark) => findMark(book, mark));

    const second = found.filter(({ column }) => column.isRecovery);
    const inTerm = found.filter(({ column }) => !column.isRecovery);

    if (
      inTerm.some(
        ({ column: { termKey }, student: { personId } }) =>
          book.termOf(personId, { subjectKey, termKey }).closedAt,
      ) ||
      (await isYearClosed({ book, db, personIds: second.map(({ student }) => student.personId) }))
    ) {
      return refuse("termClosed");
    }

    const saved = await db.query.marks.findMany({
      where: { columnId: { in: [...new Set(found.map(({ column }) => column.id))] } },
    });

    const asSaved = ({ columnId, placeId }: Found) =>
      toTypedMark(saved.find((one) => one.columnId === columnId && one.enrollmentId === placeId));

    const fitted = found.map((mark) => {
      const scale = findCellScale(book.rules, mark.student, mark.column);
      return { ...mark, before: asSaved(mark), scale, typed: fitTyped(scale, mark.typed) };
    });

    const isTheirs = ({ before, typed, was }: (typeof fitted)[number]) =>
      !isSameMark(before, was) && !isSameMark(before, typed);

    const kept = fitted.filter((mark) => !isTheirs(mark) && !isSameMark(mark.before, mark.typed));
    const [first] = kept;

    if (first) {
      await writeMarks({ actorId: actor.personId, classId: book.classId, db, marks: kept, now });
      await endAskedWork({ db, marks: kept, now });
    }

    const one = first && kept.length === 1 ? first : null;

    return {
      after: {
        marks: kept.map(({ columnId, enrollmentId, scale, typed }) => ({
          columnId,
          enrollmentId,
          mark: sayTyped(scale, typed),
        })),
        student: one?.student.name.full ?? null,
        value: one && sayTyped(one.scale, one.typed),
      },
      before: {
        marks: kept.map(({ before, columnId, enrollmentId, scale }) => ({
          columnId,
          enrollmentId,
          mark: sayTyped(scale, before),
        })),
        student: one?.student.name.full ?? null,
        value: one && sayTyped(one.scale, one.before),
      },
      output: {
        changedMeanwhile: fitted
          .filter((mark) => isTheirs(mark))
          .map(({ columnId, enrollmentId }) => ({ columnId, enrollmentId })),
      },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
