import { type StudySessionBlock } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { answerTimeZoneSchema } from "../../learner/contract";
import { MAX_ESSAY_CHARACTERS, MAX_WRITING_MS } from "./essay-limits";
import {
  type WritingDraft,
  type WritingPacing,
  type WritingPrompt,
  writingPromptSchema,
  writingResultSchema,
  writingTaskSchema,
} from "./writing-contract";

export const writingGoalIdSchema = uuidSchema()
  .nullable()
  .describe("The goal this was written for; null when the goal no longer exists");

export const writingAttemptSchema = z
  .object({ grade: writingResultSchema, text: z.string() })
  .extend({
    admissionId: uuidSchema().describe("The admission this answer was submitted under"),
    attemptId: uuidSchema(),
    blockId: uuidSchema()
      .optional()
      .describe(
        "The writing block a rewrite of this answer starts from; set while this is the block's latest graded answer",
      ),
    context: z.string().nullable().describe("The question's support text, when it has one"),
    goalId: writingGoalIdSchema,
    itemId: uuidSchema().describe("The question this answers, as a problem report names it"),
    question: z.string().nullable().describe("Null when the question no longer exists"),
    submittedAt: z.iso.datetime(),
    writing: writingPromptSchema,
    writingTask: writingTaskSchema.optional(),
  })
  .meta({ id: "WritingAttempt" });

export const essaySubmissionInputSchema = z
  .object({
    admissionId: uuidSchema().describe("The admission issued when this writing attempt started"),
    durationMs: z.int().min(0).max(MAX_WRITING_MS).meta({ description: "Time spent writing" }),
    text: z.string().max(MAX_ESSAY_CHARACTERS),
    timeZone: answerTimeZoneSchema,
  })
  .strict()
  .meta({ id: "EssaySubmissionInput" });

export type EssaySubmissionInput = z.infer<typeof essaySubmissionInputSchema>;

/** A graded answer of the block: its grade with the text it graded, by the attempt it saved. */
export const essayDraftSchema = z
  .object({
    attemptId: uuidSchema(),
    grade: writingResultSchema,
    submittedAt: z.iso.datetime(),
    text: z.string(),
    writingTask: writingTaskSchema.optional(),
  })
  .meta({ id: "EssayDraft" });

export type EssayDraft = z.infer<typeof essayDraftSchema>;

export type EssayView = {
  admissionId?: string;
  blockId: string;
  draft: WritingDraft | null;
  context: string | null;
  drafts: EssayDraft[];
  goalId: string | null;
  gradesLeft: number;
  itemId: string;
  pacing: WritingPacing;
  question: string;
  sessionId: string;
  status: StudySessionBlock["status"];
  writing: WritingPrompt;
  writingTask?: z.infer<typeof writingTaskSchema>;
};
