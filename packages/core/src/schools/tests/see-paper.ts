import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList, defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { shaped } from "../access/shaped";
import { listExpectedStudents } from "../attendance/expected-students";
import { shownNameSchema } from "../day/see-class";
import { countChoices } from "../work/question-choices";
import { showQuestion } from "../work/show-question";
import { type ReadTest, readTest } from "./hold-test";
import { tallyQuestion } from "./tally-test";
import { getTestNumber } from "./test-rules";

/** One question as one version prints it. */
export type PrintedQuestion = ReturnType<typeof showQuestion>;

/** What a phone needs to read one row or box, and to say how it went at once. */
const readRowSchema = z.object({
  /** How many bubbles. None for one answered in writing. */
  choices: z.int(),
  /** Answered with a number, which needs less room than words. */
  isNumber: z.boolean(),
  questionId: z.string(),
  /** The right bubble, from the first. Null for writing, or when the key was wrong. */
  right: z.int().nullable(),
});

const paperSchema = z.object({
  classId: z.string(),
  className: z.string(),
  isFirst: z.boolean(),
  languages: z.array(z.string()),
  /** By version, in the order each one asks. */
  layouts: z.record(z.string(), z.array(readRowSchema)),
  /** What its sheets' code says. */
  number: z.int(),
  place: z.string(),
  /** The whole questions, by version, for whoever prints. */
  printed: z.record(z.string(), z.array(shaped<PrintedQuestion>("ShownQuestion"))),
  school: z.object({
    color: z.string().nullable(),
    crestUrl: z.string().nullable(),
    id: z.string(),
    name: z.string(),
  }),
  seenBy: z.string(),
  sheets: z.array(
    z.object({
      enrollmentId: z.string().nullable(),
      isLarge: z.boolean(),
      /** Already here, so reading it again changes nothing. */
      isRead: z.boolean(),
      number: z.int(),
      variant: z.string(),
    }),
  ),
  students: z.array(z.object({ enrollmentId: z.string(), name: shownNameSchema })),
  title: z.string(),
});

export type TestOnPaper = z.output<typeof paperSchema>;

function toLayouts({ content: { questions, versions } }: ReadTest) {
  return Object.fromEntries(
    Object.entries(versions).map(([letter, asked]) => [
      letter,
      asked.flatMap(({ choices, questionId }) => {
        const question = questions.find(({ id }) => id === questionId);

        if (!question) {
          return [];
        }

        const count = countChoices(question);
        const { choices: tallied } = tallyQuestion(question, []);
        const right = choices.findIndex((index) => tallied[index]?.isRight);

        return [
          {
            choices: count,
            isNumber: question.format === "numeric",
            questionId,
            right: count === 0 || question.everyoneGetsPoints || right === -1 ? null : right,
          },
        ];
      }),
    ]),
  );
}

/** A given test as paper: what to print for each student, and what to look for on it afterwards. */
export const seeTestPaper = defineSchoolRead({
  area: "work",
  forChangers: true,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeTestPaper",
  output: paperSchema.nullable(),
  run: async ({ actor, db, now, school, target }, { assignmentId }) => {
    const test = await readTest(db, assignmentId);

    if (!test?.isGiven || test.rules.way !== "paper" || !target.classId) {
      return null;
    }

    const { content, row, rules } = test;

    const students = await listExpectedStudents({
      classId: target.classId,
      day: getSchoolDay({ now, timeZone: school.timeZone }),
      db,
      expected: null,
      school,
    });

    const works = await db.work.findMany({
      select: { enrollmentId: true },
      where: { answers: { some: { via: "sheet" } }, assignmentId },
    });

    const isRead = new Set(works.map(({ enrollmentId }) => enrollmentId));

    const { color, crestUrl, name } = await db.school.findUniqueOrThrow({
      select: { color: true, crestUrl: true, name: true },
      where: { id: school.id },
    });

    return {
      classId: target.classId,
      className: row.classSubject.schoolClass.name,
      isFirst: rules.isFirst,
      languages: [...new Set(content.questions.map(({ language }) => language))],
      layouts: toLayouts(test),
      number: getTestNumber(assignmentId),
      place: school.place,
      printed: Object.fromEntries(
        Object.entries(content.versions).map(([letter, asked]) => [
          letter,
          asked.flatMap(({ choices, questionId }) => {
            const question = content.questions.find(({ id }) => id === questionId);
            return question ? [showQuestion({ choices, question })] : [];
          }),
        ]),
      ),
      school: { color, crestUrl, id: school.id, name },
      seenBy: actor.personId,
      sheets: rules.sheets.map((sheet) => ({
        ...sheet,
        isRead: sheet.enrollmentId !== null && isRead.has(sheet.enrollmentId),
      })),
      students: students.map(({ enrollmentId, name: shown }) => ({ enrollmentId, name: shown })),
      title: row.title ?? "",
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** Which test a sheet in the pile is from, when it isn't the one being read. Null for nobody's here. */
export const listTestsByNumber = defineSchoolList({
  area: "work",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ number: z.int().min(0), schoolId: uuidSchema() }),
  name: "listTestsByNumber",
  output: z.object({
    found: z
      .object({ assignmentId: z.string(), className: z.string(), title: z.string() })
      .nullable(),
  }),
  run: async ({ reach }, { number }) => {
    const tests = await reach.assignment.findMany({
      select: {
        classSubject: { select: { schoolClass: { select: { name: true } } } },
        id: true,
        title: true,
      },
      where: { givenById: { not: null }, kind: "test" },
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
