import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { storedItemSchema } from "../../library/items/item-content";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { readTestSkill } from "../../library/items/practice-bank";
import { type GivenQuestion } from "../work/assignment-content";
import { pickReceivers, readClassToGive } from "../work/given-to";
import { isOldEnough } from "../work/old-enough";
import { copyBankQuestions } from "../work/practice-questions";
import { toJson } from "../work/to-json";
import { holdDraftTest, newQuestionId, toDraftContent } from "./hold-test";
import {
  MOST_MINUTES,
  MOST_QUESTIONS,
  MOST_TRIES,
  MOST_VERSIONS,
  TEST_WAYS,
  type TestRules,
} from "./test-rules";

const MAX_TITLE = 120;
const MAX_WORDS = 2000;
const MOST_CHOICES = 5;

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
    isFirst: z.boolean(),
    itemIds: z.array(uuidSchema()).max(MOST_QUESTIONS),
    title: titleSchema,
  }),
  load: ({ itemIds }) => copyBankQuestions(itemIds),
  name: "draftTest",
  output: z.object({ assignmentId: uuidSchema() }),
  run: async ({ db, loaded: copied, now, school, target }, { classSubjectId, isFirst, title }) => {
    const { classId } = target;

    if (!classId) {
      return refuse("notInClass");
    }

    const given = await readClassToGive({ classId, db, now, school });

    if (!given.isYearOpen) {
      return refuse("yearClosed");
    }

    const receivers = pickReceivers({ enrollmentIds: [], given });
    refuseTooOld(copied, receivers?.youngest ?? null);

    const id = randomUUIDv7();
    const questions = copied.map(({ question }) => question);

    await db.assignment.create({
      data: {
        classId,
        classSubjectId,
        content: toDraftContent(questions),
        givenById: null,
        id,
        kind: "test",
        rules: toJson({ isFirst, levels: toLevels(copied) } satisfies Partial<TestRules>),
        title,
      },
    });

    return {
      after: { questions: questions.length, title },
      before: null,
      output: { assignmentId: id },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

const ownQuestionSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("choice"),
    options: z.array(z.string().trim().min(1).max(MAX_WORDS)).min(2).max(MOST_CHOICES),
    right: z
      .int()
      .min(0)
      .max(MOST_CHOICES - 1),
    text: z.string().trim().min(1).max(MAX_WORDS),
  }),
  z.strictObject({
    kind: z.literal("written"),
    /** What a good answer says, for whoever checks it. */
    sample: z.string().trim().max(MAX_WORDS),
    text: z.string().trim().min(1).max(MAX_WORDS),
  }),
]);

export type OwnQuestion = z.input<typeof ownQuestionSchema>;

/** A question that's only this test's: a teacher wrote it, or a model did and they accepted it. */
function toQuestion({
  language,
  own,
  skillId,
}: {
  language: string;
  own: z.output<typeof ownQuestionSchema>;
  skillId: string | null;
}): GivenQuestion {
  const shared = { context: null, image: null, visual: null };

  const stored =
    own.kind === "choice"
      ? {
          content: {
            ...shared,
            options: own.options.map((text, index) => ({
              isCorrect: index === own.right,
              misconception: null,
              reason: "",
              text,
            })),
            question: own.text,
            select: 1,
          },
          format: "multipleChoice",
        }
      : {
          content: {
            ...shared,
            acceptedAnswers: [],
            keyPoints: [own.sample || own.text],
            question: own.text,
            sampleAnswer: own.sample,
          },
          format: "typed",
        };

  return {
    ...storedItemSchema.parse(stored),
    citation: null,
    id: newQuestionId(),
    itemId: null,
    language,
    picture: null,
    points: 1,
    set: null,
    skillId,
  };
}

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
        one.id === change.questionId ? copied.map(({ question }) => question) : [one],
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
    default:
      return null;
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
    default:
      return rules;
  }
}

/** One thing about a test still being made. Refused with `given` once a student could have it. */
export const changeTest = defineSchoolChange({
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema(), change: changeSchema }),
  load: async ({ change }) => ({
    copied:
      change.kind === "add" || change.kind === "swap" ? await copyBankQuestions([change.itemId]) : [],
    skill: change.kind === "own" && change.skillId ? await readTestSkill(change.skillId) : null,
  }),
  name: "changeTest",
  output: z.object({}),
  run: async (
    { db, loaded: { copied, skill }, now, school, target },
    { assignmentId, change },
  ) => {
    const { content, row, rules } = await holdDraftTest(db, assignmentId);
    const given = await readClassToGive({ classId: target.classId ?? "", db, now, school });

    if (change.kind === "add" || change.kind === "swap") {
      if (copied.length === 0) {
        return refuse("noQuestions");
      }

      refuseTooOld(copied, pickReceivers({ enrollmentIds: [], given })?.youngest ?? null);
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

    await db.assignment.update({
      data: {
        ...(next && { content: toDraftContent(next) }),
        rules: toJson({
          ...changeRules(rules, change),
          levels: { ...rules.levels, ...toLevels(copied) },
        } satisfies TestRules),
        ...(change.kind === "title" && { title: change.title }),
      },
      where: { id: assignmentId },
    });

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
    await db.assignment.delete({ where: { id: assignmentId } });

    return {
      after: { dropped: true },
      before: { title: row.title },
      output: { classId: row.classId },
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
