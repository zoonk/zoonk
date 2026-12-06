import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { answerDurationSchema, answerTimeZoneSchema } from "../learner/contract";
import { lessonStepAnswerSchema } from "../lesson-player/contract";

const SAY_IT_LISTENING_REASONS = ["cantTalk", "noMicrophone", "helpRefused"] as const;

export type SayItListeningReason = (typeof SAY_IT_LISTENING_REASONS)[number];

export const sayItListeningInputSchema = z
  .object({
    answer: lessonStepAnswerSchema,
    attemptId: uuidSchema().describe(
      "Your id for this answer: sent again with it (a retry), it's recorded once",
    ),
    durationMs: answerDurationSchema,
    reason: z
      .enum(SAY_IT_LISTENING_REASONS)
      .meta({
        description:
          "Why the learner listened instead of speaking: they can't talk today (`cantTalk`), the device has no microphone they can use (`noMicrophone`), or a spoken answer's check was refused for its help limit (`helpRefused`)",
      }),
    stepId: uuidSchema().meta({ description: "The say-it's speaking screen (`sayIt.step.id`)" }),
    timeZone: answerTimeZoneSchema,
  })
  .strict()
  .meta({ id: "SayItListeningInput" });

export type SayItListeningInput = z.infer<typeof sayItListeningInputSchema>;
