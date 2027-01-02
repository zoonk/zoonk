import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { refuse } from "../access/define-school-capability";
import { type GivenQuestion } from "../work/assignment-content";
import { type ClassToGive, getYoungestInClass } from "../work/given-to";
import { canBeAsked, isHeardAt } from "../work/old-enough";
import { type copyBankQuestions } from "../work/practice-questions";
import { toQuestion } from "./own-question";
import { type LoadedQuestion, QUESTION_CHANGES } from "./question-change";
import { triesSchema, versionsSchema } from "./test-asks";
import { TEST_WAYS, type TestRules } from "./test-rules";

const MAX_TITLE = 120;
const MOST_IN_CLASS = 200;

export const testTitleSchema = z.string().trim().min(1).max(MAX_TITLE);

export type Copied = Awaited<ReturnType<typeof copyBankQuestions>>;

export function refuseTooOld(copied: Copied, youngest: number | null) {
  const isFine =
    copied.length === 0 ||
    (youngest !== null && copied.every(({ stage }) => canBeAsked({ age: youngest, stage })));

  return isFine ? null : refuse("tooOldForThem");
}

/** One thing about a test still being made. */
export const testChangeSchema = z.discriminatedUnion("kind", [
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
  z.strictObject({
    /** Empty for the whole class, whoever joins it later included. */
    enrollmentIds: z.array(uuidSchema()).max(MOST_IN_CLASS),
    kind: z.literal("students"),
  }),
]);

type Change = z.output<typeof testChangeSchema>;
export type TestChange = z.input<typeof testChangeSchema>;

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
    case "students":
    case "title":
    case "tries":
    case "versions":
    case "way":
      return null;
    default:
      return change satisfies never;
  }
}

export function changeRules(rules: TestRules, change: Change): TestRules {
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
    case "students":
      // A few of a class hold up no cards together.
      return change.enrollmentIds.length > 0 && rules.way === "cards"
        ? { ...rules, way: "paper" }
        : rules;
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

/** Stops what can't be changed about a test, or by this person. */
export function refuseChange({
  change,
  copied,
  given,
  rules,
}: {
  change: Change;
  copied: Copied;
  given: ClassToGive;
  rules: TestRules;
}) {
  if (rules.round && change.kind !== "fit" && change.kind !== "way") {
    return refuse("officeKeeps");
  }

  const inClass = new Set(given.enrollments.map(({ id }) => id));

  switch (change.kind) {
    case "add":
    case "swap":
      return copied.length === 0
        ? refuse("noQuestions")
        : refuseTooOld(copied, getYoungestInClass(given));
    case "fit":
      return inClass.has(change.enrollmentId) ? null : refuse("notInClass");
    case "students":
      // A class's first test is everybody's, and whoever comes after it gets their own.
      if (rules.isFirst) {
        return refuse("wholeClass");
      }

      return change.enrollmentIds.every((id) => inClass.has(id)) ? null : refuse("notInClass");
    case "own":
      // Somebody would have to read it.
      return isHeardAt(getYoungestInClass(given)) ? refuse("tooOldForThem") : null;
    case "drop":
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
