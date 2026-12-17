import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { pointsMinimumSchema } from "../../library/exams/blueprint-contract";
import { writingZeroKindSchema, writtenGradingSchema } from "../../library/exams/written-grading";
import { getWritingRowDecimals } from "./_utils/writing-decimals";
import { withSavedNextStep } from "./_utils/writing-next-step";
import { MAX_ESSAY_CHARACTERS } from "./essay-limits";
import { WRITING_CHARACTERS_PER_LINE, WRITING_MAX_CHARACTERS_PER_LINE } from "./writing-lines";

const taskKey = z.string().min(1);
const lines = z.int().positive().nullable();
const points = z.number().positive().nullable();

const writingTaskPosition = {
  distinctLines: z
    .boolean()
    .describe("Whether only one question in the written test has this stated line limit"),
  number: z.int().positive().describe("The first question number for this task in notice order"),
  total: z
    .int()
    .positive()
    .describe("The number of questions in the written test, counting repeats"),
};

export const writtenTasksSchema = z
  .array(
    z
      .object({ count: z.int().positive(), description: z.string() })
      .meta({ id: "WrittenTaskFact" }),
  )
  .describe("The tasks listed for this written test, excluding provisional practice prompts.");

export const writingTaskSchema = z
  .object({ lines, points, ...writingTaskPosition })
  .meta({ id: "WritingTask", override: { additionalProperties: false } });

const writingBasisSchema = z.object({
  criteria: z.array(z.object({ id: z.string(), name: z.string(), points })),
  keySource: z.enum(["notice", "publishedStandard", "practiceKey"]),
  lines,
  minimumWords: z.int().nonnegative(),
  partMinimum: z
    .object({ max: z.number().positive().nullable(), minimum: pointsMinimumSchema })
    .optional()
    .describe("The written test’s overall minimum and maximum recorded when the prompt was issued"),
  points,
  taskKey,
  title: z.string().min(1),
});

const promptFields = writingBasisSchema.extend({
  part: z.string().min(1).nullish().describe("The written test this task belongs to, when known"),
});

export const writingPromptSchema = promptFields
  .extend({
    charactersPerLine: z
      .int()
      .positive()
      .describe("Characters a line in a typical hand, as the estimated line count uses"),
    maxCharactersPerLine: z
      .int()
      .positive()
      .describe(
        "The densest handwriting a board read in full; text past `lines` even at this width is not graded",
      ),
    place: z
      .object({ number: z.int().positive(), total: z.int().positive() })
      .optional()
      .describe("The task’s position within the written test in this mock"),
  })
  .meta({ id: "WritingPrompt" });

/** The widths are measured on real handwriting, so a saved task reads at today's, never its own. */
export function readWritingPrompt(value: unknown): z.infer<typeof writingPromptSchema> {
  return {
    ...promptFields.parse(value),
    charactersPerLine: WRITING_CHARACTERS_PER_LINE,
    maxCharactersPerLine: WRITING_MAX_CHARACTERS_PER_LINE,
  };
}

const keyedWritingRowKind = z.enum(["definitePoint", "judgedScale"]);
export const writingRowKind = z.enum(["boardScale", ...keyedWritingRowKind.options]);
export type WritingRowKind = z.infer<typeof writingRowKind>;

const aspectAwardSchema = z.object({ points: z.number().nonnegative(), text: z.string().min(1) });

const aspectSchema = z.object({
  awards: z
    .array(aspectAwardSchema)
    .min(2)
    .optional()
    .describe("Its steps of credit, lowest first; absent when it is earned whole or not at all"),
  criterionId: z.string(),
  description: z.string(),
  kind: keyedWritingRowKind.optional(),
  points,
});

export const writtenItemSchema = writingBasisSchema.extend({
  aspects: z.array(aspectSchema),
  assessedSkillIds: z.array(uuidSchema()).min(1),
  /** The learner's options it was written for; only learners with the same options get it. */
  chosenSubjects: z.array(z.string()).optional(),
  grading: writtenGradingSchema,
  part: z.string().min(1).optional(),
  /** The subject its question is on, so the next prompt of the task can take another. */
  subject: z.string().optional(),
  /** Previous release only: it requires this while it serves open tabs. Drop once a release with this line is published. */
  unit: z.literal("answer").optional(),
});

export const writingDraftSchema = z
  .object({
    admissionId: uuidSchema(),
    revision: z.int().nonnegative(),
    text: z.string().max(MAX_ESSAY_CHARACTERS),
  })
  .meta({ id: "WritingDraft" });

export const saveWritingDraftSchema = writingDraftSchema.strict().meta({ id: "SaveWritingDraft" });

export const writingStartInputSchema = z
  .object({
    previousAttemptId: uuidSchema()
      .optional()
      .describe("The graded attempt the learner chose to rewrite"),
  })
  .strict()
  .meta({ id: "WritingStartInput" });

export const writingStartSchema = z
  .discriminatedUnion("status", [
    z.object({ admissionId: uuidSchema(), status: z.literal("ready") }),
    z.object({ runId: z.string(), status: z.literal("writing") }),
    z.object({
      returnsOn: z.iso.date(),
      status: z.literal("limitReached"),
      task: z
        .object({
          description: z.string(),
          distinctLines: writingTaskPosition.distinctLines.optional(),
          lines,
          minutes: z.int().positive(),
          number: writingTaskPosition.number.optional(),
          points,
          taskKey,
          total: writingTaskPosition.total.optional(),
          writingTask: writingTaskSchema.optional(),
        })
        .optional()
        .describe("The writing task and its estimated practice time in minutes"),
    }),
  ])
  .meta({ id: "WritingStart" });

export const writingPacingSchema = z
  .object({
    minutes: z.int().positive(),
    source: z.enum(["official", "estimated", "personal", "practice"]),
  })
  .meta({ id: "WritingPacing" });

export const writingBlockSchema = z.object({
  admissionId: uuidSchema().nullable(),
  draft: writingDraftSchema.omit({ admissionId: true }).nullable(),
  taskKey,
  /** Previous release only: it requires this while it serves open tabs. Drop once a release with this line is published. */
  unit: z.literal("answer").optional(),
});

export const writingAvailabilitySchema = z
  .discriminatedUnion("status", [
    z.object({ status: z.enum(["available", "continue"]) }).meta({ id: "WritingAvailabilityOpen" }),
    z.object({ returnsOn: z.iso.date(), status: z.literal("tomorrow") }),
  ])
  .meta({ id: "WritingAvailability" });

export const writingNeedsChoiceSchema = z.object({
  choiceGroups: z
    .array(z.string())
    .min(1)
    .describe("The notice names of the exam choices this writing depends on"),
  status: z.literal("needsChoice"),
});

export type WritingNeedsChoice = z.infer<typeof writingNeedsChoiceSchema>;

const writingConditionsSchema = z.object({
  admissionId: uuidSchema(),
  estimatedLines: z.int().nonnegative(),
  origin: z.enum(["block", "mock"]),
  timed: z.boolean(),
  version: z.enum(["firstDraft", "rewrite"]),
});

export const writingRangeSchema = z
  .object({ high: z.number(), low: z.number() })
  .meta({ id: "WritingRange" });

export const writingScaleSchema = z.enum(["points", "levels"]);
export const writingDecimalsSchema = z.int().nonnegative();

const feedback = z.object({
  criteria: z.array(
    z.object({
      comment: z.string(),
      id: z.string(),
      level: z.enum(["missing", "partial", "strong", "complete"]),
      name: z.string(),
      quote: z.string().nullable(),
    }),
  ),
  errors: z.array(
    z.object({
      correction: z.string(),
      kind: z.string(),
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
  progress: z.object({ fixed: z.array(z.string()), persists: z.array(z.string()) }).nullable(),
  zeroKind: writingZeroKindSchema.optional(),
  zeroReason: z
    .string()
    .nullable()
    .optional()
    .describe("The exam's rule that gives this answer a zero, in the notice's words"),
});

export const writingResultSchema = z
  .discriminatedUnion("kind", [
    feedback.extend({ kind: z.literal("levels") }),
    feedback.extend({
      content: writingRangeSchema,
      decimals: writingDecimalsSchema.optional(),
      deduction: writingRangeSchema.describe("Nonnegative points deducted for language"),
      kind: z.literal("points"),
      max: z.number().positive(),
      rows: z.array(
        z.object({
          decimals: writingDecimalsSchema.optional(),
          earned: z.number().describe("Points earned, or the lower end of a ranged criterion"),
          id: z.string(),
          max: z.number().positive(),
          range: writingRangeSchema.optional(),
        }),
      ),
      total: writingRangeSchema,
      zeroReason: z
        .string()
        .nullable()
        .describe("The exam's rule that gives this answer a zero, in the notice's words"),
    }),
  ])
  .meta({ id: "WritingResult" });

export const writtenAnswerSchema = z.object({
  conditions: writingConditionsSchema,
  examBlueprintId: uuidSchema().nullable(),
  grade: writingResultSchema.transform(withSavedNextStep).transform((grade): WritingResult => {
    if (grade.kind !== "points") {
      return grade;
    }

    return {
      ...grade,
      rows: grade.rows.map((row) => ({ ...row, decimals: getWritingRowDecimals(row) })),
    };
  }),
  grader: z.object({ model: z.string(), promptVersion: z.string() }).optional(),
  itemId: uuidSchema(),
  mockPrompt: z
    .object({ area: z.string().nullable(), context: z.string().nullable(), question: z.string() })
    .optional(),
  text: z.string(),
  writing: writtenItemSchema
    .omit({ aspects: true, chosenSubjects: true, subject: true })
    .extend({
      part: z.string().min(1).nullable(),
      rowKinds: z.array(writingRowKind).min(1).optional(),
    }),
  writingTask: writingTaskSchema.optional(),
});

export type WritingDraft = z.infer<typeof writingDraftSchema>;
export type WritingPrompt = z.infer<typeof writingPromptSchema>;

export type WritingPacing = z.infer<typeof writingPacingSchema>;

export type WritingConditions = z.infer<typeof writingConditionsSchema>;

export type WritingTaskSummary = NonNullable<
  Extract<z.infer<typeof writingStartSchema>, { status: "limitReached" }>["task"]
>;

export type WritingResult = z.infer<typeof writingResultSchema>;

export const writingBlockInputSchema = z.strictObject({ taskKey: z.string().min(1).optional() });
