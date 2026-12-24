import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { saveResult } from "./hold-subject";
import { readYearEnds } from "./judge-year";
import { paperFactsSchema } from "./paper-facts";
import { readClassPapers } from "./read-class-papers";
import { readMarkBook } from "./read-mark-book";

const ofClass = z.strictObject({ classId: uuidSchema() });
const wholeClass = ({ classId }: { classId: string }) => ({ wholeClass: classId });

/** Every report card of a class, with what's left before its year can be closed. */
export const seePapers = defineSchoolRead({
  area: "marks",
  input: ofClass,
  name: "seePapers",
  output: z.object({
    classId: z.string(),
    /** The terms every subject has closed. */
    closedTerms: z.array(z.string()),
    facts: paperFactsSchema,
    /** Every class of the school prints from here. */
    mayPrintAll: z.boolean(),
    schoolId: z.string(),
    year: z.object({
      isClosed: z.boolean(),
      mayClose: z.boolean(),
      /** Students whose year people decide together. */
      toDecide: z.int(),
      /** Students with a term, a second exam or their attendance still missing. */
      waiting: z.int(),
    }),
  }),
  run: async ({ db, may, now, school }, { classId }) => {
    const { book, facts } = await readClassPapers({ classId, db, now, school });
    const { rules, students, subjects, year } = book;
    const ends = await readYearEnds({ book, db });

    return {
      classId,
      closedTerms: rules.terms.flatMap(({ key }) =>
        subjects.length > 0 &&
        subjects.every((subject) =>
          students.some(
            ({ enrollmentId }) =>
              book.savedOf({ enrollmentId, subjectKey: subject.key, termKey: key })?.closedAt,
          ),
        )
          ? [key]
          : [],
      ),
      facts,
      mayPrintAll: may("change", "classes"),
      schoolId: school.id,
      year: {
        isClosed: ends.length > 0 && ends.every(({ isClosed }) => isClosed),
        mayClose: year.state !== "closed" && may("change", "marks") && may("see", "results"),
        toDecide: ends.filter(({ left }) => left === "decision").length,
        waiting: ends.filter(({ left }) => left === "marks").length,
      },
    };
  },
  target: wholeClass,
});

/**
 * Writes down how each student of a class ended the year. The rules suggest it and a person closes it, once
 * nothing is missing and whoever the teachers had to decide about was decided.
 */
export const closeClassYear = defineSchoolChange({
  alsoChanges: ["people", "results"],
  area: "marks",
  input: ofClass,
  name: "closeClassYear",
  output: z.object({}),
  run: async ({ db, may, now, school }, { classId }) => {
    if (!may("see", "results")) {
      return refuse("someoneAbove");
    }

    await db.$queryRaw`SELECT id FROM school_classes WHERE id = ${classId}::uuid FOR UPDATE`;
    const book = await readMarkBook({ classId, db, now, school });
    const ends = await readYearEnds({ book, db });

    if (ends.some(({ left }) => left === "decision")) {
      return refuse("toDecide");
    }

    if (ends.some(({ left }) => left === "marks")) {
      return refuse("missing");
    }

    for (const { result, student } of ends) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await saveResult(db, {
        classId,
        data: {
          calculated: {
            because: result.because,
            outcome: result.outcome,
            subjects: result.subjects,
          },
          closedAt: now,
        },
        place: { classSubjectId: null, enrollmentId: student.enrollmentId, termKey: null },
      });
    }

    const count = (outcome: string) =>
      ends.filter(({ result }) => result.outcome === outcome).length;

    return {
      after: { closed: ends.length, failed: count("failed"), passed: count("passed") },
      before: null,
      output: {},
    };
  },
  target: wholeClass,
});
