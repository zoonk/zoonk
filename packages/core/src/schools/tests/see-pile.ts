import "server-only";
import { getPaper } from "@zoonk/utils/paper-size";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList, defineSchoolRead } from "../access/define-school-capability";
import { listClassmates, readInClassNow } from "../attendance/expected-students";
import { shownNameSchema } from "../day/see-class";
import { readTest } from "./hold-test";
import { layoutsSchema, toLayouts } from "./paper-layouts";
import { getTestNumber } from "./test-rules";

const pileSchema = z.object({
  className: z.string(),
  isFirst: z.boolean(),
  layouts: layoutsSchema,
  /** What its sheets' code says. */
  number: z.int(),
  /** What it's printed on, which says where everything on a sheet is. */
  paper: z.enum(["a4", "letter"]),
  schoolId: z.string(),
  seenBy: z.string(),
  sheets: z.array(
    z.object({
      /** Whose it is by now. Null for one with no name, or whose student wrote on another. */
      enrollmentId: z.string().nullable(),
      number: z.int(),
      /** The rows of it already here, from the first. */
      rowsRead: z.array(z.int()),
      variant: z.string(),
    }),
  ),
  students: z.array(z.object({ enrollmentId: z.string(), name: shownNameSchema })),
});

export type TestPile = z.output<typeof pileSchema>;

/** A given test as a pile of paper: what to look for on each sheet, whose it is, and what's in already. */
export const seePile = defineSchoolRead({
  area: "work",
  forChangers: true,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  isOnPhone: true,
  name: "seePile",
  output: pileSchema.nullable(),
  run: async ({ actor, db, now, school, target }, { assignmentId }) => {
    const test = await readTest(db, assignmentId);

    if (!test?.isGiven || test.rules.way !== "paper" || !target.classId) {
      return null;
    }

    const students = await listClassmates({
      db,
      school,
      where: await readInClassNow({ classId: target.classId, db, now, school }),
    });

    const works = await db.query.works.findMany({
      columns: { enrollmentId: true, sheet: true },
      where: { assignmentId },
      with: { answers: { columns: { questionKey: true } } },
    });

    const workOf = new Map(works.map((work) => [work.sheet, work]));
    const hasOne = new Set(works.map(({ enrollmentId }) => enrollmentId));
    const layouts = toLayouts(test);

    return {
      className: test.row.classSubject.schoolClass.name,
      isFirst: test.rules.isFirst,
      layouts,
      number: getTestNumber(assignmentId),
      paper: getPaper(school.place),
      schoolId: school.id,
      seenBy: actor.personId,
      sheets: test.rules.sheets.map(({ enrollmentId: printedFor, number, variant }) => {
        const work = workOf.get(number);
        const said = new Set(work?.answers.map(({ questionKey }) => questionKey));
        const isFree = printedFor !== null && !hasOne.has(printedFor);

        return {
          enrollmentId: work?.enrollmentId ?? (isFree ? printedFor : null),
          number,
          rowsRead: (layouts[variant] ?? []).flatMap(({ questionId }, index) =>
            said.has(questionId) ? [index + 1] : [],
          ),
          variant,
        };
      }),
      students: students.map(({ enrollmentId, name }) => ({ enrollmentId, name })),
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** Which test a sheet in the pile is from, when it isn't the one being read. Null for nobody's here. */
export const listTestsByNumber = defineSchoolList({
  area: "work",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ number: z.int().min(0), schoolId: uuidSchema() }),
  isOnPhone: true,
  name: "listTestsByNumber",
  output: z.object({
    found: z
      .object({ assignmentId: z.string(), className: z.string(), title: z.string() })
      .nullable(),
  }),
  run: async ({ reach }, { number }) => {
    const tests = await reach.assignments.findMany({
      columns: { id: true, title: true },
      where: { givenById: { isNotNull: true }, kind: "test" },
      with: { classSubject: { columns: {}, with: { schoolClass: { columns: { name: true } } } } },
    });

    const found = tests.find(({ id }) => getTestNumber(id) === number);

    return {
      found: found
        ? {
            assignmentId: found.id,
            className: found.classSubject.schoolClass.name,
            title: found.title ?? "",
          }
        : null,
    };
  },
});
