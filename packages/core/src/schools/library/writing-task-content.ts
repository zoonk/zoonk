import { WRITING_KINDS } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { z } from "zod";
import { textToReadFirstSchema } from "../writing/text-to-read-first";
import { toChecksSchema } from "./plan-content";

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

/** `WritingTask.checks`. */
export const writingTaskChecksSchema = toChecksSchema(["request", "texts"]);
