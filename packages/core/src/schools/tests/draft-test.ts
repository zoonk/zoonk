import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { findSchoolPlace } from "../schools/school-place";
import { type GivenQuestion } from "../work/assignment-content";
import { getYoungestInClass, readClassToGive } from "../work/given-to";
import { isOldEnough } from "../work/old-enough";
import { type copyBankQuestions } from "../work/practice-questions";
import { toJson } from "../work/to-json";
import { holdDraftTest, toDraftContent } from "./hold-test";
import { toQuestion } from "./own-question";
import { type LoadedQuestion, QUESTION_CHANGES, loadQuestionChange } from "./question-change";
import {
  askSchema,
  loadAsks,
  testSetupSchema,
  toGivenQuestions,
  triesSchema,
  versionsSchema,
} from "./test-asks";
import {
  MOST_QUESTIONS,
  TEST_WAYS,
  type TestRules,
  madeFromExamSchema,
  readTestRules,
  sayWhichTest,
} from "./test-rules";

const MAX_TITLE = 120;

export const MAKING_ONE = "makingOne";

export const testTitleSchema = z.string().trim().min(1).max(MAX_TITLE);

type Copied = Awaited<ReturnType<typeof copyBankQuestions>>;

export function refuseTooOld(copied: Copied, youngest: number | null) {
  const isFine =
    copied.length === 0 ||
    (youngest !== null && copied.every(({ stage }) => isOldEnough({ age: youngest, stage })));

  return isFine ? null : refuse("tooOldForThem");
}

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

    refuseTooOld(copied, getYoungestInClass(given));

    if (isOnlyOne) {
      await db.execute(
        sql`SELECT id FROM class_subjects WHERE id = ${classSubjectId}::uuid FOR UPDATE`,
      );

      const drafts = await db.query.assignments.findMany({
        columns: { rules: true },
        where: {
          classSubjectId,
          givenById: { isNull: true },
          kind: "test",
          roundTestId: { isNull: true },
        },
      });

      if (drafts.some(({ rules }) => !readTestRules(rules).isFirst)) {
        return refuse(MAKING_ONE);
      }
    }

    const id = randomUUIDv7();

    const questions = toGivenQuestions({ askOf: exam?.askOf, asks, byId: actor.personId, loaded });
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
          ...(isWithoutCards && { way: "paper" }),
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

const changeSchema = z.discriminatedUnion("kind", [
  ...QUESTION_CHANGES,
  z.strictObject({ kind: z.literal("title"), title: testTitleSchema }),
  z.strictObject({ kind: z.literal("way"), way: z.enum(TEST_WAYS) }),
  z.strictObject({ kind: z.literal("versions"), versions: versionsSchema }),
  z.strictObject({ kind: z.literal("tries"), tries: triesSchema }),
  z.strictObject({
    enrollmentId: uuidSchema(),
    isLarge: z.boolean(),
    isShort: z.boolean(),
    kind: z.literal("fit"),
  }),
]);

type Change = z.output<typeof changeSchema>;
export type TestChange = z.input<typeof changeSchema>;

export function changeQuestions({
  byId,
  change,
  copied,
  language,
  questions,
  skill,
}: {
  /** Whoever is changing it. Null for an office's, which a school's copy never names. */
  byId: string | null;
  change: Change;
  copied: Copied;
  language: string;
  skill: LoadedQuestion["skill"];
  questions: readonly GivenQuestion[];
}): GivenQuestion[] | null {
  const asked = new Set(questions.flatMap(({ itemId }) => itemId ?? []));
  // The same one pressed twice, or by two people, is asked once.
  const fresh = copied.filter(({ question }) => !question.itemId || !asked.has(question.itemId));

  switch (change.kind) {
    case "add":
      return [...questions, ...fresh.map(({ question }) => question)];
    case "swap":
      return questions.flatMap((one) =>
        one.id === change.questionId && fresh.length > 0
          ? fresh.map(({ question }) =>
              // Another on the same skill stands for the same code of the exam.
              one.askId && question.skillId === one.skillId
                ? { ...question, askId: one.askId }
                : question,
            )
          : [one],
      );
    case "drop":
      return questions.filter(({ id }) => id !== change.questionId);
    case "own":
      return [
        ...questions,
        toQuestion({
          byId,
          language: skill?.language ?? language,
          own: change.question,
          skillId: skill?.id ?? null,
        }),
      ];
    case "fit":
    case "minutes":
    case "title":
    case "tries":
    case "versions":
    case "way":
      return null;
    default:
      return change satisfies never;
  }
}

function changeRules(rules: TestRules, change: Change): TestRules {
  switch (change.kind) {
    case "fit": {
      const { enrollmentId, isLarge, isShort } = change;
      const { [enrollmentId]: _before, ...others } = rules.fit;

      return {
        ...rules,
        fit: isLarge || isShort ? { ...others, [enrollmentId]: { isLarge, isShort } } : others,
      };
    }
    case "minutes":
      return { ...rules, minutes: change.minutes };
    case "tries":
      return { ...rules, tries: change.tries };
    case "versions":
      return { ...rules, versions: change.versions };
    case "way":
      return { ...rules, way: change.way };
    case "add":
    case "drop":
    case "own":
    case "swap":
    case "title":
      return rules;
    default:
      return change satisfies never;
  }
}

/** One thing about a test still being made. Refused with `given` once a student could have it. */
export const changeTest = defineSchoolChange({
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema(), change: changeSchema }),
  load: ({ change }) => loadQuestionChange(change),
  name: "changeTest",
  output: z.object({}),
  run: async (
    { actor, db, loaded: { copied, skill }, now, school, target },
    { assignmentId, change },
  ) => {
    const { content, row, rules } = await holdDraftTest(db, assignmentId);
    const given = await readClassToGive({ classId: target.classId ?? "", db, now, school });

    if (rules.round && change.kind !== "fit" && change.kind !== "way") {
      return refuse("officeKeeps");
    }

    if (change.kind === "add" || change.kind === "swap") {
      if (copied.length === 0) {
        return refuse("noQuestions");
      }

      refuseTooOld(copied, getYoungestInClass(given));
    }

    if (change.kind === "fit" && !given.enrollments.some(({ id }) => id === change.enrollmentId)) {
      return refuse("notInClass");
    }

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
            ...changeRules(rules, change),
            levels: { ...rules.levels, ...toLevels(copied) },
          } satisfies TestRules),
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
  run: async ({ db }, { assignmentId }) => {
    const { row } = await holdDraftTest(db, assignmentId);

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
