import {
  codeRunPhaseSchema,
  codeRunResultSchema,
} from "@zoonk/core/library/activities/programs/sandbox-contract";
import { type StepStreamMessage } from "@zoonk/core/workflows/steps";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** Built from the schemas' shapes, since zod-openapi writes a second copy of a registered schema another one uses. */
export const codeRunEventSchema = z
  .discriminatedUnion("event", [
    z
      .object({ data: z.object(codeRunPhaseSchema.shape), event: z.literal("phase") })
      .meta({ title: "Phase" }),
    z
      .object({ data: z.object(codeRunResultSchema.shape), event: z.literal("result") })
      .meta({ title: "Result" }),
  ])
  .meta({
    description: "One Server-Sent Event: its `event` name and the JSON in its `data`",
    id: "CodeRunEvent",
  });

export type CodeRunEvent = z.infer<typeof codeRunEventSchema>;

export const generationEventSchema = z
  .object({
    at: z.number().int().optional(),
    entityId: z.string().optional(),
    lessonId: z.string().optional(),
    lessonMinutes: z.number().int().optional(),
    lessonTitle: z.string().optional(),
    reason: z
      .enum(["aiGenerationFailed", "contentValidationFailed", "declined", "notFound"])
      .optional(),
    skillName: z.string().optional(),
    status: z.enum(["started", "completed", "error"]),
    step: z.string(),
  } satisfies { [Field in keyof Required<StepStreamMessage>]: z.ZodType<StepStreamMessage[Field]> })
  .meta({ description: "The JSON in one event's `data`", id: "GenerationEvent" });

export const studyReminderPushSchema = z
  .object({ goalId: uuidSchema(), type: z.literal("study_reminder") })
  .meta({
    description: "The data an installed app reads from a study reminder's push notification",
    id: "StudyReminderPush",
  });

export type StudyReminderPush = z.infer<typeof studyReminderPushSchema>;
