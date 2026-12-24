import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { assignmentContentSchemas } from "../work/assignment-content";
import { FILE_ANSWERS } from "../work/file-answers";
import { toJson } from "../work/to-json";
import { COUNTS_FOR_NOTHING } from "./cell";
import { findTerm, holdSubject, isTermClosed } from "./hold-subject";
import { type BookColumn, toHomeworkKey } from "./mark-columns";
import { type MarkBook } from "./read-mark-book";
import { canBeColumn } from "./read-work-says";
import { isYearClosed } from "./save-marks";
import { isInClosedTerm } from "./work-columns";

const MAX_TITLE = 60;
const MAX_WEIGHT = 100;

const title = z.string().trim().min(1).max(MAX_TITLE);
const weight = z.number().positive().max(MAX_WEIGHT);
const inSubject = z.strictObject({ classSubjectId: uuidSchema() });

const sourceSchema = z.discriminatedUnion("is", [
  z.strictObject({ is: z.literal("byHand") }),
  z.strictObject({ is: z.literal("homework") }),
  /** The second exam after the year. */
  z.strictObject({ is: z.literal("recovery") }),
  z.strictObject({ assignmentId: uuidSchema(), is: z.literal("work") }),
]);

/** A column's own key is what keeps two people from adding the same one. */
async function toKey({
  classSubjectId,
  db,
  source,
  termKey,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  source: z.output<typeof sourceSchema>;
  termKey: string;
}): Promise<{ assignmentId: string | null; key: string }> {
  if (source.is === "homework") {
    return { assignmentId: null, key: toHomeworkKey(termKey) };
  }

  if (source.is !== "work") {
    return { assignmentId: null, key: source.is === "recovery" ? source.is : randomUUIDv7() };
  }

  const { assignmentId } = source;
  const given = await db.assignment.findFirst({ where: { classSubjectId, id: assignmentId } });
  return given && canBeColumn(given) ? { assignmentId, key: assignmentId } : refuse("notFound");
}

/** Work that marks itself or that a teacher reads, everything done at home, or one written by hand. */
export const addMarkColumn = defineSchoolChange({
  area: "marks",
  input: inSubject.extend({ source: sourceSchema, termKey: z.string(), title, weight }),
  name: "addMarkColumn",
  output: z.object({ columnId: uuidSchema() }),
  run: async ({ db, now, school, target }, { classSubjectId, source, termKey, ...named }) => {
    const { book, subjectKey } = await holdSubject({
      classId: target.classId,
      classSubjectId,
      db,
      now,
      school,
    });

    const term = findTerm(book, termKey);
    const isRecovery = source.is === "recovery";

    if (!isRecovery && isTermClosed({ book, subjectKey, termKey })) {
      return refuse("termClosed");
    }

    const { assignmentId, key } = await toKey({ classSubjectId, db, source, termKey });

    await db.markColumn.createMany({
      data: {
        ...named,
        assignmentId,
        classId: book.classId,
        classSubjectId,
        isRecovery,
        key,
        termKey: term.key,
      },
      skipDuplicates: true,
    });

    const { id } = await db.markColumn.findUniqueOrThrow({
      select: { id: true },
      where: { classSubjectKey: { classSubjectId, key } },
    });

    return {
      after: { source: source.is, title: named.title, weight: named.weight },
      before: null,
      output: { columnId: id },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

async function holdColumn({
  columnId,
  ...given
}: Parameters<typeof holdSubject>[0] & { columnId: string }): Promise<{
  book: MarkBook;
  column: BookColumn;
  /** This class closed its term for anybody, or the year of a second exam was. */
  isClosed: boolean;
}> {
  const { book, subjectKey } = await holdSubject(given);
  const column = book.columns.find(({ id }) => id === columnId) ?? refuse("notFound");
  const { isRecovery, termKey } = column;
  const personIds = book.students.map(({ personId }) => personId);

  const isClosed = isRecovery
    ? await isYearClosed({ book, db: given.db, personIds })
    : isTermClosed({ book, subjectKey, termKey });

  return { book, column, isClosed };
}

const ofColumn = inSubject.extend({ columnId: uuidSchema() });

export const changeMarkColumn = defineSchoolChange({
  area: "marks",
  input: ofColumn.extend({ title, weight }),
  name: "changeMarkColumn",
  output: z.object({}),
  run: async ({ db, now, school, target }, { classSubjectId, columnId, ...next }) => {
    const { classId } = target;
    const held = await holdColumn({ classId, classSubjectId, columnId, db, now, school });

    if (held.isClosed) {
      return refuse("termClosed");
    }

    const { column } = held;
    const isLine = column.kind === "habit" || column.kind === "skill";
    const kept = isLine ? { ...next, weight: COUNTS_FOR_NOTHING } : next;
    await db.markColumn.update({ data: kept, where: { id: columnId } });

    return { after: kept, before: { title: column.title, weight: column.weight }, output: {} };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/**
 * Takes a column out with the marks written in it. The work it came from stays. One that counted in somebody's
 * closed term stays too, or a mistake in it could never be put right.
 */
export const removeMarkColumn = defineSchoolChange({
  area: "marks",
  input: ofColumn,
  name: "removeMarkColumn",
  output: z.object({}),
  run: async ({ db, now, school, target }, { classSubjectId, columnId }) => {
    const { classId } = target;
    const held = await holdColumn({ classId, classSubjectId, columnId, db, now, school });

    if (held.isClosed || (await isInClosedTerm(db, columnId))) {
      return refuse("termClosed");
    }

    const { column } = held;

    const marks = await db.mark.findMany({
      select: { enrollmentId: true, isExcused: true, level: true, number: true },
      where: { columnId },
    });

    await db.mark.deleteMany({ where: { columnId } });
    await db.markColumn.delete({ where: { id: columnId } });

    return {
      after: { marks: [], title: null },
      before: { marks, title: column.title },
      output: {},
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/**
 * Asks the students who owe a mark for the work itself: it's on their Today to hand in, by any day, and what
 * they hand in waits for the teacher beside the empty mark.
 */
export const askForMissing = defineSchoolChange({
  alsoChanges: ["learning", "work"],
  area: "marks",
  input: ofColumn.extend({ enrollmentIds: z.array(uuidSchema()).min(1) }),
  name: "askForMissing",
  output: z.object({ asked: z.int() }),
  run: async (
    { actor, db, may, now, school, target },
    { classSubjectId, columnId, enrollmentIds },
  ) => {
    const { classId } = target;
    const held = await holdColumn({ classId, classSubjectId, columnId, db, now, school });
    const { book, column } = held;

    if (!may("change", "work") || column.kind !== "byHand") {
      return refuse("cantAsk");
    }

    const owing = book.students.filter(({ enrollmentId, hasLeft }) => {
      const cell = book.partOf(enrollmentId, columnId)?.cell;

      return (
        !hasLeft &&
        enrollmentIds.includes(enrollmentId) &&
        cell?.state === "missing" &&
        !cell.isAsked
      );
    });

    const ids = owing.map((student) => student.enrollmentId);

    if (ids.length === 0) {
      return refuse("nothingMissing");
    }

    if (column.assignmentId) {
      await db.assignment.update({
        data: { enrollmentIds: { push: ids } },
        where: { id: column.assignmentId },
      });
    } else {
      const content = assignmentContentSchemas.file.parse({ accepts: FILE_ANSWERS, prompt: "" });

      const { id } = await db.assignment.create({
        data: {
          classId: book.classId,
          classSubjectId,
          content: toJson(content),
          enrollmentIds: ids,
          givenById: actor.personId,
          kind: "file",
          title: column.title,
        },
      });

      await db.markColumn.update({ data: { assignmentId: id }, where: { id: columnId } });
    }

    return {
      after: { asked: owing.map(({ name }) => name.full).join(", "), title: column.title },
      before: null,
      output: { asked: ids.length },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
