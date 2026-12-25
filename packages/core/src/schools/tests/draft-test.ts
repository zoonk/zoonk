import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readTestSkill } from "../../library/items/practice-bank";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type GivenQuestion } from "../work/assignment-content";
import { getYoungestInClass, readClassToGive } from "../work/given-to";
import { isOldEnough } from "../work/old-enough";
import { copyBankQuestions } from "../work/practice-questions";
import { toJson } from "../work/to-json";
import { holdDraftTest, toDraftContent } from "./hold-test";
import { ownQuestionSchema, toQuestion } from "./own-question";
import {
  MOST_MINUTES,
  MOST_QUESTIONS,
  MOST_TRIES,
  MOST_VERSIONS,
  TEST_WAYS,
  type TestRules,
  madeFromExamSchema,
} from "./test-rules";

const MAX_TITLE = 120;

const titleSchema = z.string().trim().min(1).max(MAX_TITLE);

type Copied = Awaited<ReturnType<typeof copyBankQuestions>>;

function refuseTooOld(copied: Copied, youngest: number | null) {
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
    classSubjectId: uuidSchema(),
    /** The official exam it was drafted from, with its clock. */
    exam: madeFromExamSchema
      .extend({
        /** By question of the bank, the exam's own code it was picked for. */
        askOf: z.record(z.string(), uuidSchema()),
        minutes: z.int().min(1).max(MOST_MINUTES),
      })
      .optional(),
    isFirst: z.boolean(),
    itemIds: z.array(uuidSchema()).max(MOST_QUESTIONS),
    title: titleSchema,
  }),
  load: ({ itemIds }) => copyBankQuestions(itemIds),
  name: "draftTest",
  output: z.object({ assignmentId: uuidSchema() }),
  run: async (
    { db, loaded: copied, now, school, target },
    { classSubjectId, exam, isFirst, title },
  ) => {
    const { classId } = target;

    if (!classId) {
      return refuse("notInClass");
    }

    const given = await readClassToGive({ classId, db, now, school });

    if (!given.isYearOpen) {
      return refuse("yearClosed");
    }

    refuseTooOld(copied, getYoungestInClass(given));

    const id = randomUUIDv7();

    const questions = copied.map(({ question }) => {
      const askId = question.itemId ? exam?.askOf[question.itemId] : undefined;
      return askId ? { ...question, askId } : question;
    });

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
          ...(exam && { exam: madeFromExamSchema.parse(exam), minutes: exam.minutes }),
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
  z.strictObject({ itemId: uuidSchema(), kind: z.literal("add") }),
  z.strictObject({ itemId: uuidSchema(), kind: z.literal("swap"), questionId: uuidSchema() }),
  z.strictObject({
    kind: z.literal("own"),
    question: ownQuestionSchema,
    /** What it asks for, so its answers say what each student knows. */
    skillId: uuidSchema().nullable(),
  }),
  z.strictObject({ kind: z.literal("drop"), questionId: uuidSchema() }),
  z.strictObject({ kind: z.literal("title"), title: titleSchema }),
  z.strictObject({ kind: z.literal("way"), way: z.enum(TEST_WAYS) }),
  z.strictObject({ kind: z.literal("versions"), versions: z.int().min(1).max(MOST_VERSIONS) }),
  z.strictObject({ kind: z.literal("tries"), tries: z.int().min(1).max(MOST_TRIES) }),
  z.strictObject({
    kind: z.literal("minutes"),
    minutes: z.int().min(1).max(MOST_MINUTES).nullable(),
  }),
  z.strictObject({
    enrollmentId: uuidSchema(),
    isLarge: z.boolean(),
    isShort: z.boolean(),
    kind: z.literal("fit"),
  }),
]);

type Change = z.output<typeof changeSchema>;
export type TestChange = z.input<typeof changeSchema>;

function changeQuestions({
  change,
  copied,
  language,
  questions,
  skill,
}: {
  change: Change;
  copied: Copied;
  language: string;
  skill: Awaited<ReturnType<typeof readTestSkill>>;
  questions: readonly GivenQuestion[];
}): GivenQuestion[] | null {
  switch (change.kind) {
    case "add":
      return [...questions, ...copied.map(({ question }) => question)];
    case "swap":
      return questions.flatMap((one) =>
        one.id === change.questionId
          ? copied.map(({ question }) =>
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
  load: async ({ change }) => ({
    copied:
      change.kind === "add" || change.kind === "swap"
        ? await copyBankQuestions([change.itemId])
        : [],
    skill: change.kind === "own" && change.skillId ? await readTestSkill(change.skillId) : null,
  }),
  name: "changeTest",
  output: z.object({}),
  run: async ({ db, loaded: { copied, skill }, now, school, target }, { assignmentId, change }) => {
    const { content, row, rules } = await holdDraftTest(db, assignmentId);
    const given = await readClassToGive({ classId: target.classId ?? "", db, now, school });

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
    const next = changeQuestions({ change, copied, language, questions, skill });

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
      after: { change: kind, title: row.title, ...("question" in what ? {} : toFields(what)) },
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

    foundRow(
      await db
        .delete(tables.assignments)
        .where(eq(tables.assignments.id, assignmentId))
        .returning({ id: tables.assignments.id }),
    );

    return {
      after: { dropped: true },
      before: { title: row.title },
      output: { classId: row.classId },
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
