import { type EssayView, writingGoalIdSchema } from "@zoonk/core/exams/essays/essay-contract";
import {
  writingDraftSchema,
  writingPacingSchema,
  writingPromptSchema,
  writingResultSchema,
  writingTaskSchema,
} from "@zoonk/core/exams/essays/writing-contract";
import { StudyBlockStatus } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const essayViewResponseSchema = z
  .object({
    admissionId: uuidSchema().optional().describe("The current admission issued for this block"),
    blockId: uuidSchema(),
    context: z.string().nullable(),
    draft: writingDraftSchema.nullable(),
    drafts: z.array(
      z.object({
        attemptId: uuidSchema(),
        grade: writingResultSchema,
        submittedAt: z.iso.datetime(),
        text: z.string(),
        writingTask: writingTaskSchema.optional(),
      }),
    ),
    goalId: writingGoalIdSchema,
    gradesLeft: z
      .number()
      .int()
      .min(0)
      .describe(
        "Extra writing starts left today. An essay the goal's plan holds, or an answer already admitted, can still be submitted.",
      ),
    itemId: uuidSchema().describe("The question, as a problem report names it"),
    pacing: writingPacingSchema,
    question: z.string(),
    sessionId: uuidSchema(),
    status: z.enum(StudyBlockStatus),
    writing: writingPromptSchema,
    writingTask: writingTaskSchema.optional(),
  })
  .meta({ id: "Essay" }) satisfies z.ZodType<EssayView>;

export const writingAttemptPathParamsSchema = z.object({ attemptId: uuidSchema() });
