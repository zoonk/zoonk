import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type Scale } from "../places/place-schema";
import { holdSubject, isTermClosed } from "./hold-subject";
import { readSavedYears } from "./judge-year";
import { type BookColumn } from "./mark-columns";
import { type BookStudent, type MarkBook } from "./read-mark-book";
import { type TypedMark, fitMark, isSameMark, toTypedMark, typedMarkSchema } from "./typed-mark";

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

type Found = MarkToSave & { column: BookColumn; student: BookStudent };

export function findMark(book: MarkBook, mark: MarkToSave): Found {
  const column = book.columns.find(({ id }) => id === mark.columnId);
  const student = book.students.find(({ enrollmentId }) => enrollmentId === mark.enrollmentId);
  return column && student ? { ...mark, column, student } : refuse("notFound");
}

/** Whether somebody already wrote down how this class ended the year. */
export async function isYearClosed(db: SchoolsDb, book: MarkBook): Promise<boolean> {
  const years = await readSavedYears(
    db,
    book.students.map(({ enrollmentId }) => enrollmentId),
  );

  return [...years.values()].some(({ calculated }) => calculated !== null);
}

/** Whether the mark's term, or the year for a second exam, was already closed for this student's class. */
export async function isMarkClosed({
  book,
  column,
  db,
  subjectKey,
}: {
  book: MarkBook;
  column: BookColumn;
  db: SchoolsDb;
  subjectKey: string;
}): Promise<boolean> {
  return column.isRecovery
    ? isYearClosed(db, book)
    : isTermClosed({ book, subjectKey, termKey: column.termKey });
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
}: {
  actorId: string;
  classId: string;
  db: SchoolsDb;
  marks: readonly MarkToSave[];
}): Promise<void> {
  const places = marks.map(({ columnId, enrollmentId }) => ({ columnId, enrollmentId }));
  await db.mark.deleteMany({ where: { OR: places } });

  await db.mark.createMany({
    data: marks.flatMap(({ columnId, enrollmentId, typed }) =>
      typed.is === "blank"
        ? []
        : [
            {
              changedById: actorId,
              classId,
              columnId,
              enrollmentId,
              isExcused: typed.is === "excused",
              level: typed.is === "mark" && typeof typed.value === "string" ? typed.value : null,
              number: typed.is === "mark" && typeof typed.value === "number" ? typed.value : null,
            },
          ],
    ),
  });
}

/** One mark typed, or a whole column pasted. A mark somebody else changed meanwhile stays theirs. */
export const saveMarks = defineSchoolChange({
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

    for (const column of new Set(found.map((mark) => mark.column))) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      if (await isMarkClosed({ book, column, db, subjectKey })) {
        return refuse("termClosed");
      }
    }

    const saved = await db.mark.findMany({
      where: { columnId: { in: [...new Set(found.map(({ column }) => column.id))] } },
    });

    const asSaved = ({ columnId, enrollmentId }: MarkToSave) =>
      toTypedMark(
        saved.find((one) => one.columnId === columnId && one.enrollmentId === enrollmentId),
      );

    const fitted = found.map((mark) => ({
      ...mark,
      before: asSaved(mark),
      typed: fitTyped(mark.student.scale, mark.typed),
    }));

    const isTheirs = ({ before, typed, was }: (typeof fitted)[number]) =>
      !isSameMark(before, was) && !isSameMark(before, typed);

    const kept = fitted.filter((mark) => !isTheirs(mark) && !isSameMark(mark.before, mark.typed));
    const [first] = kept;

    if (first) {
      await writeMarks({ actorId: actor.personId, classId: book.classId, db, marks: kept });
    }

    const one = first && kept.length === 1 ? first : null;

    return {
      after: {
        marks: kept.map(({ columnId, enrollmentId, student, typed }) => ({
          columnId,
          enrollmentId,
          mark: sayTyped(student.scale, typed),
        })),
        student: one?.student.name.full ?? null,
        value: one && sayTyped(one.student.scale, one.typed),
      },
      before: {
        marks: kept.map(({ before, columnId, enrollmentId, student }) => ({
          columnId,
          enrollmentId,
          mark: sayTyped(student.scale, before),
        })),
        student: one?.student.name.full ?? null,
        value: one && sayTyped(one.student.scale, one.before),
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
