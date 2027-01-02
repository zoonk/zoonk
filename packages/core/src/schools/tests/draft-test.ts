import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { findSchoolPlace } from "../schools/school-place";
import { getYoungestInClass, readClassToGive } from "../work/given-to";
import { isHeardAt } from "../work/old-enough";
import { toJson } from "../work/to-json";
import { holdDraftTest, pickWay, toDraftContent } from "./hold-test";
import { refuseSecondDraft } from "./only-draft";
import { loadQuestionChange } from "./question-change";
import { askSchema, loadAsks, refuseOurs, testSetupSchema, toGivenQuestions } from "./test-asks";
import {
  type Copied,
  changeQuestions,
  changeRules,
  refuseChange,
  refuseTooOld,
  testChangeSchema,
  testTitleSchema,
} from "./test-change";
import { MOST_QUESTIONS, type TestRules, madeFromExamSchema, sayWhichTest } from "./test-rules";

function toLevels(copied: Copied): TestRules["levels"] {
  return Object.fromEntries(copied.map(({ level, question }) => [question.id, level]));
}

/**
 * Starts a test nobody has been given: no student sees it, and it's its teacher's to change. The questions are
 * the bank's own, read again here.
 */
export const draftTest = defineSchoolChange({
  area: "work",
  input: z.strictObject({
    asks: z.array(askSchema).max(MOST_QUESTIONS),
    classSubjectId: uuidSchema(),
    /** The official exam it was drafted from. */
    exam: madeFromExamSchema
      .extend({
        /** By question of the bank, the exam's own code it was picked for. */
        askOf: z.record(z.string(), uuidSchema()),
      })
      .optional(),
    isFirst: z.boolean(),
    /** Refused with `makingOne` when somebody started another for this class's subject just before. */
    isOnlyOne: z.boolean().optional(),
    /** What it starts with. What's left out is as any new test's. */
    setup: testSetupSchema.partial().optional(),
    title: testTitleSchema,
  }),
  load: loadAsks,
  name: "draftTest",
  output: z.object({ assignmentId: uuidSchema() }),
  run: async (
    { actor, db, loaded, now, school, target },
    { asks, classSubjectId, exam, isFirst, isOnlyOne, setup, title },
  ) => {
    const { classId } = target;
    const { copied } = loaded;

    if (!classId) {
      return refuse("notInClass");
    }

    const given = await readClassToGive({ classId, db, now, school });

    if (!given.isYearOpen) {
      return refuse("yearClosed");
    }

    refuseOurs(school, copied);
    refuseTooOld(copied, getYoungestInClass(given));

    if (isOnlyOne) {
      await refuseSecondDraft(db, classSubjectId);
    }

    const id = randomUUIDv7();

    const questions = toGivenQuestions({ askOf: exam?.askOf, asks, byId: actor.personId, loaded });
    const isHeard = isHeardAt(getYoungestInClass(given));
    const isWithoutCards = setup?.way === "cards" && findSchoolPlace(school).answerCards === false;

    await db
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId,
        content: toDraftContent(questions),
        givenById: null,
        id,
        kind: "test",
        rules: toJson({
          ...setup,
          ...(setup?.way && { way: isWithoutCards ? "paper" : pickWay(school, setup.way) }),
          ...(isHeard && { way: pickWay(school, "screens") }),
          ...(exam && { exam: madeFromExamSchema.parse(exam) }),
          isFirst,
          levels: toLevels(copied),
        } satisfies Partial<TestRules>),
        title,
      });

    return {
      after: { questions: questions.length, title },
      before: null,
      output: { assignmentId: id },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/** One thing about a test still being made. Refused with `given` once a student could have it. */
export const changeTest = defineSchoolChange({
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema(), change: testChangeSchema }),
  load: ({ change }) => loadQuestionChange(change),
  name: "changeTest",
  output: z.object({}),
  run: async (
    { actor, db, loaded: { copied, skill }, now, school, target },
    { assignmentId, change },
  ) => {
    refuseOurs(school, copied);
    const { content, row, rules } = await holdDraftTest({ db, school }, assignmentId);
    const given = await readClassToGive({ classId: target.classId ?? "", db, now, school });

    refuseChange({ change, copied, given, rules });

    const { questions } = content;
    const [language = "en"] = given.rules.languages;
    const byId = actor.personId;
    const next = changeQuestions({ byId, change, copied, language, questions, skill });

    if (next && next.length > MOST_QUESTIONS) {
      return refuse("tooMany");
    }

    const { kind, ...what } = change;

    foundRow(
      await db
        .update(tables.assignments)
        .set({
          ...(next && { content: toDraftContent(next) }),
          rules: toJson({
            ...changeRules(
              rules,
              change.kind === "way" ? { ...change, way: pickWay(school, change.way) } : change,
            ),
            levels: { ...rules.levels, ...toLevels(copied) },
          } satisfies TestRules),
          ...(change.kind === "students" && { enrollmentIds: change.enrollmentIds }),
          ...(change.kind === "title" && { title: change.title }),
        })
        .where(eq(tables.assignments.id, assignmentId))
        .returning({ id: tables.assignments.id }),
    );

    return {
      after: {
        change: kind,
        ...("question" in what || "title" in what ? {} : toFields(what)),
        ...sayWhichTest({ ...row, title: change.kind === "title" ? change.title : row.title }),
      },
      before: { questions: questions.length },
      output: {},
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** Only what says which one it was. */
function toFields(what: object): Record<string, string | number | boolean | null> {
  return Object.fromEntries(
    Object.entries(what).filter(([, value]) => typeof value !== "object" || value === null),
  );
}

/** A draft its teacher doesn't want. Nobody was given it, so nothing of anyone's goes with it. */
export const dropTest = defineSchoolChange({
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "dropTest",
  output: z.object({ classId: uuidSchema() }),
  run: async ({ db, school }, { assignmentId }) => {
    const { row } = await holdDraftTest({ db, school }, assignmentId);

    if (row.roundTestId) {
      return refuse("officeKeeps");
    }

    foundRow(
      await db
        .delete(tables.assignments)
        .where(eq(tables.assignments.id, assignmentId))
        .returning({ id: tables.assignments.id }),
    );

    return {
      after: { dropped: true },
      before: sayWhichTest(row),
      output: { classId: row.classId },
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
