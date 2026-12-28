import "server-only";
import { foundRow } from "@zoonk/db";
import { getPaper } from "@zoonk/utils/paper-size";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { shaped } from "../access/shaped";
import { shownNameSchema } from "../day/see-class";
import { FIRST_VERSION } from "../work/assignment-content";
import { makeVersion } from "../work/make-version";
import { showQuestion } from "../work/show-question";
import { type ReadTest, limitDraft, readTest } from "./hold-test";
import { layoutsSchema, toLayouts } from "./paper-layouts";
import { getTestNumber, sheetSchema } from "./test-rules";
import { listWhoTakes } from "./who-takes";

/** One question as one version prints it. */
export type PrintedQuestion = ReturnType<typeof showQuestion>;

const paperSchema = z.object({
  className: z.string(),
  languages: z.array(z.string()),
  layouts: layoutsSchema,
  /** Null for as long as they need. */
  minutes: z.int().nullable(),
  /** What its sheets' code says. */
  number: z.int(),
  /** What it's printed on, which says where everything on a sheet is. */
  paper: z.enum(["a4", "letter"]),
  /** The whole questions, by version. */
  printed: z.record(z.string(), z.array(shaped("ShownQuestion"))),
  school: z.object({ crestUrl: z.string().nullable(), name: z.string() }),
  sheets: z.array(sheetSchema),
  students: z.array(z.object({ enrollmentId: z.string(), name: shownNameSchema })),
  title: z.string(),
});

export type TestOnPaper = z.output<typeof paperSchema>;

/**
 * One given on paper as it was, and one still being made as its first version would be, which `makeVersion` lays out
 * the same when it's given: so what a teacher sees before is what comes out.
 */
async function readPaper({
  assignmentId,
  db,
  school,
}: {
  assignmentId: string;
  db: SchoolsDb;
  school: SchoolFacts;
}): Promise<ReadTest | null> {
  const found = await readTest(db, assignmentId);
  const test = found && limitDraft(school, found);

  if (test?.rules.way !== "paper") {
    return null;
  }

  const { content, isGiven, rules } = test;
  const { questions } = content;
  const letter = FIRST_VERSION;

  return isGiven
    ? test
    : {
        ...test,
        content: {
          ...content,
          versions: { [letter]: makeVersion({ assignmentId, letter, questions }) },
        },
        rules: { ...rules, sheets: [] },
      };
}

/** A test as paper: what to print for each student, or what it looks like while nobody was given it. */
export const seeTestPaper = defineSchoolRead({
  area: "work",
  forChangers: true,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeTestPaper",
  output: paperSchema.nullable(),
  run: async ({ db, now, school }, { assignmentId }) => {
    const test = await readPaper({ assignmentId, db, school });

    if (!test) {
      return null;
    }

    const { content, row, rules } = test;
    const students = await listWhoTakes({ db, now, school, test });

    const { crestUrl, name } = foundRow(
      await db.query.schools.findFirst({
        columns: { crestUrl: true, name: true },
        where: { id: school.id },
      }),
    );

    return {
      className: row.classSubject.schoolClass.name,
      languages: [...new Set(content.questions.map(({ language }) => language))],
      layouts: toLayouts(test),
      minutes: rules.minutes,
      number: getTestNumber(assignmentId),
      paper: getPaper(school.place),
      printed: Object.fromEntries(
        Object.entries(content.versions).map(([letter, asked]) => [
          letter,
          asked.flatMap(({ choices, questionId }) => {
            const question = content.questions.find(({ id }) => id === questionId);
            return question ? [showQuestion({ choices, question })] : [];
          }),
        ]),
      ),
      school: { crestUrl, name },
      sheets: rules.sheets,
      students: students.map(({ enrollmentId, name: shown }) => ({ enrollmentId, name: shown })),
      title: row.title ?? "",
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
