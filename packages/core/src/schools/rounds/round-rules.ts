import { type RoundTest } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { minutesSchema } from "../tests/test-asks";
import { type GivenQuestion, testDraftSchema } from "../work/assignment-content";

/** As many as a class has time for, with a few on most of what a year asks. */
export const ROUND_QUESTIONS = 20;

export const keptKeySchema = z.strictObject({ at: z.iso.datetime(), questionId: uuidSchema() });

type SaidWrong = { at: string; questionId: string };

/** What teachers say of a key since its office last looked at it. */
export function isUnread(
  said: SaidWrong,
  kept: readonly z.output<typeof keptKeySchema>[],
): boolean {
  return !kept.some(({ at, questionId }) => questionId === said.questionId && at >= said.at);
}

/**
 * `RoundTest.rules`. Every school of a town reads a copy of it, so nothing about a student or a class is ever here.
 */
const roundRulesSchema = z.strictObject({
  /** Keys the office or our team put right since it was given, as `fixKey` takes them. */
  fixed: z
    .array(
      z.strictObject({
        at: z.iso.datetime(),
        by: z.enum(["office", "zoonk"]),
        questionId: uuidSchema(),
        right: z.int().min(0).nullable(),
      }),
    )
    .default([]),
  /** Keys a teacher said are wrong, and the office looked at and left as they are. */
  kept: z.array(keptKeySchema).default([]),
  /** Null for as long as they need. */
  minutes: minutesSchema.default(null),
});

export type RoundRules = z.output<typeof roundRulesSchema>;

function readRoundRules(rules: unknown): RoundRules {
  return roundRulesSchema.parse(rules);
}

/** `RoundTest.content`: what it asks. Each class gets versions of its own when its teacher gives it. */
const roundContentSchema = z.object({ questions: testDraftSchema.shape.questions });

export function readRoundQuestions(content: unknown): GivenQuestion[] {
  return roundContentSchema.parse(content).questions;
}

export type ReadRoundTest = Omit<RoundTest, "content" | "rules"> & {
  questions: GivenQuestion[];
  rules: RoundRules;
};

export function parseRoundTest({ content, rules, ...row }: RoundTest): ReadRoundTest {
  return { ...row, questions: readRoundQuestions(content), rules: readRoundRules(rules) };
}
