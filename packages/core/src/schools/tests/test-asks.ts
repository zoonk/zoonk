import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { refuse } from "../access/define-school-capability";
import { type SchoolFacts } from "../access/school-facts";
import { hasLessons } from "../plans/school-plan";
import { type GivenQuestion } from "../work/assignment-content";
import { copyBankQuestions } from "../work/practice-questions";
import { ownQuestionSchema, toQuestion } from "./own-question";
import { MOST_MINUTES, MOST_TRIES, MOST_VERSIONS, TEST_WAYS, type TestWay } from "./test-rules";

export const minutesSchema = z.int().min(1).max(MOST_MINUTES).nullable();
export const triesSchema = z.int().min(1).max(MOST_TRIES);
export const versionsSchema = z.int().min(1).max(MOST_VERSIONS);

/** One of the bank's, which is read again, or one a teacher wrote. */
export const askSchema = z.union([
  z.strictObject({ itemId: uuidSchema() }),
  z.strictObject({
    /** Whoever makes the test wrote it. A colleague's is still theirs in a copy, and never leaves its school. */
    isTheirs: z.boolean(),
    language: z.string(),
    question: ownQuestionSchema,
    skillId: uuidSchema().nullable(),
  }),
]);

export type TestAsk = z.input<typeof askSchema>;
type Ask = z.output<typeof askSchema>;

/** How a class answers it: what a copy of a test keeps of the first one. */
export const testSetupSchema = z.strictObject({
  minutes: minutesSchema,
  tries: triesSchema,
  versions: versionsSchema,
  way: z.enum(TEST_WAYS),
});

/**
 * The bank's questions are ours, and a screen is for a student who has lessons on one: a school on the other plan
 * makes its tests of its own questions, on paper or with cards.
 */
export function refuseOurs(school: Pick<SchoolFacts, "plan">, copied: readonly unknown[]): void {
  if (copied.length > 0 && !hasLessons(school.plan)) {
    refuse("noQuestions");
  }
}

/** The way it starts, or paper when that one isn't there for this school. */
export function pickWay(school: Pick<SchoolFacts, "plan">, way: TestWay): TestWay {
  return way === "screens" && !hasLessons(school.plan) ? "paper" : way;
}

/** What the library says of each, read before a school's records open. */
export async function loadAsks({ asks }: { asks: readonly Ask[] }) {
  const itemIds = asks.flatMap((ask) => ("itemId" in ask ? [ask.itemId] : []));
  const skillIds = asks.flatMap((ask) => ("itemId" in ask ? [] : (ask.skillId ?? [])));

  const [copied, skills] = await Promise.all([
    copyBankQuestions(itemIds),
    getSkillNameRows(toIdKey(skillIds)),
  ]);

  return { copied, skillIds: new Set(skills.map(({ id }) => id)) };
}

/** The questions as a test keeps them, in the order asked for. One the bank no longer asks is left out. */
export function toGivenQuestions({
  askOf = {},
  asks,
  byId,
  loaded: { copied, skillIds },
}: {
  /** By question of the bank, the exam's own code it was picked for. */
  askOf?: Record<string, string>;
  asks: readonly Ask[];
  /** Who makes the test. Null for an office's, which a school's copy never names. */
  byId: string | null;
  loaded: Awaited<ReturnType<typeof loadAsks>>;
}): GivenQuestion[] {
  return asks.flatMap((ask): GivenQuestion[] => {
    if (!("itemId" in ask)) {
      const { isTheirs, language, question: own, skillId } = ask;
      const known = skillId !== null && skillIds.has(skillId) ? skillId : null;
      return [toQuestion({ byId: isTheirs ? byId : null, language, own, skillId: known })];
    }

    const { question } = copied.find((one) => one.question.itemId === ask.itemId) ?? {};
    const askId = askOf[ask.itemId];
    return question ? [askId ? { ...question, askId } : question] : [];
  });
}
