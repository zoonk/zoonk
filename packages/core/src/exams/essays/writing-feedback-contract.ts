import { z } from "zod";
import { writingZeroKindSchema } from "../../library/exams/written-grading";

const writingLevel = z.enum(["missing", "partial", "strong", "complete"]);

const writingItemSchema = z
  .object({
    description: z.string(),
    level: writingLevel,
    met: z
      .string()
      .nullable()
      .describe(
        "The step of credit the answer reached, in the answer key's words; null for an item earned whole or not at all",
      ),
    next: z
      .string()
      .nullable()
      .describe(
        "What an answer with all of the item's credit does, in the answer key's words, however many steps away; null at the top step and for an item earned whole or not at all",
      ),
    points: z
      .object({
        decimals: z.int().nonnegative(),
        earned: z.number().nonnegative(),
        max: z.number().nonnegative(),
      })
      .optional()
      .describe("Absent when the item isn't part of a score in points"),
    quote: z.string().nullable().describe("The passage of the answer that earned the step"),
  })
  .meta({ id: "WritingItem" });

export const writingFeedbackSchema = z.object({
  criteria: z.array(
    z.object({
      comment: z.string(),
      example: z
        .string()
        .nullable()
        .optional()
        .describe(
          "A rewrite of the quoted passage, or a sentence to add, that earns what's missing",
        ),
      id: z.string(),
      items: z
        .array(writingItemSchema)
        .optional()
        .describe("What the answer key splits the criterion into, in its order"),
      level: writingLevel,
      limit: z
        .string()
        .optional()
        .describe("The exam's rule that capped this criterion, set when it lowered it"),
      name: z.string(),
      quote: z.string().nullable(),
    }),
  ),
  errors: z.array(
    z.object({
      correction: z.string(),
      kind: z.string().describe("The error's name in the learner's language"),
      quote: z.string().min(1),
      start: z
        .int()
        .nonnegative()
        .describe("UTF-16 code units from the start of the submitted text"),
    }),
  ),
  estimatedLines: z
    .int()
    .nonnegative()
    .optional()
    .describe("Approximate lines in the submitted text"),
  ignoredFrom: z
    .int()
    .nonnegative()
    .nullable()
    .describe("UTF-16 offset where text exceeds the line limit"),
  nextStep: z
    .object({
      criterionId: z.string(),
      example: z.string().nullable(),
      kind: z.enum(["criterion", "limit", "short", "zero"]).optional(),
      quote: z.string().nullable(),
      text: z.string(),
      title: z.string().nullable().optional(),
    })
    .nullable(),
  zeroKind: writingZeroKindSchema.optional(),
  zeroQuote: z
    .string()
    .optional()
    .describe("The passage of the answer that falls under the zero rule, such as its real topic"),
  zeroReason: z
    .string()
    .nullable()
    .optional()
    .describe("The exam's rule that gives this answer a zero, in the notice's words"),
});

export const writingProgressSchema = z
  .object({ fixed: z.array(z.string()), persists: z.array(z.string()) })
  .nullable()
  .describe(
    "What this answer changed since the version just before it on the same block: `fixed`, the criteria whose level rose or whose fewest points pass that version's most; `persists`, the criterion that version's step worked on, where it isn't better. Null when there's no earlier version or nothing to say.",
  );
