import { WRITING_KINDS } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { z } from "zod";
import { textToReadFirstSchema } from "../writing/text-to-read-first";
import { swapSchema } from "./plan-content";

/** `WritingTask.content`: what a teacher gives, before they change it. */
export const writingTaskContentSchema = z.object({
  /** Which of our lists of points it's read for. Null when none fits, and the teacher reads it their own way. */
  kind: z.enum(WRITING_KINDS).nullable(),
  request: z.string(),
  /** `textId` is our library's own text, whose words nobody changes. */
  texts: z.array(textToReadFirstSchema.extend({ textId: z.string().nullable() })),
  title: z.string(),
});
export type WritingTaskContent = z.output<typeof writingTaskContentSchema>;

/** `WritingTask.checks`: how it was checked, and what each check said. */
export const writingTaskChecksSchema = z.object({
  /** Words that were wrong in an earlier version. Only what fixes a mistake has them. */
  corrects: z.array(swapSchema).default([]),
  findings: z.array(
    z.object({
      piece: z.enum(["request", "texts"]),
      problem: z.string(),
      reviewer: z.enum(["code", "solver", "student", "teacher"]),
      stops: z.boolean(),
      swap: swapSchema.nullable(),
    }),
  ),
  fixes: z.int(),
  models: z.array(z.string()),
  /** A stopped one keeps why, and no teacher ever sees it. */
  status: z.enum(["ready", "stopped"]),
});
