import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { statedLevelSchema } from "../learner/placement/placement-contract";
import { goalCreateInputSchema, goalDraftSchema } from "./goal-contract";
import { MAX_SAVED_GOAL_TITLE_LENGTH } from "./goal-input-limits";

export const coursePathStartInputSchema = goalCreateInputSchema
  .pick({ timeZone: true })
  .extend({
    chapterId: uuidSchema()
      .optional()
      .meta({ description: "A chapter of the course where the plan starts" }),
    job: z
      .string()
      .trim()
      .min(1)
      .max(MAX_SAVED_GOAL_TITLE_LENGTH)
      .optional()
      .meta({
        description:
          "One of the exam page's `jobs`, by name: the plan is for that job, phase or paper. Left out, or a name the exam doesn't have, onboarding asks which one when there are several",
      }),
    language: goalDraftSchema.shape.language
      .optional()
      .meta({
        description:
          "The language the learner studies in. When omitted, the course’s language is used",
      }),
    level: statedLevelSchema
      .nullable()
      .optional()
      .meta({
        description:
          "The learner's level in the course, asked before the start: null for a quick test (placement finds it). Absent, onboarding asks it",
      }),
    targetDate: z.iso.date().optional().meta({ description: "The day the exam takes place" }),
  })
  .strict()
  .meta({ id: "CoursePathStartInput" });

export type CoursePathStartInput = z.infer<typeof coursePathStartInputSchema>;
