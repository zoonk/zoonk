import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { answerDurationSchema, answerTimeZoneSchema } from "../learner/contract";
import { lessonStepAnswerSchema, lessonStepCheckInputSchema } from "../lesson-player/contract";

export const blockScreenAnswerInputSchema = z
  .object({
    answer: z.union([
      lessonStepAnswerSchema,
      z
        .object({ dontKnow: z.literal(true) })
        .strict()
        .meta({ description: "The learner asked to see the answer, which counts as a miss" }),
    ]),
    durationMs: answerDurationSchema,
    itemId: uuidSchema().meta({ description: "The question whose screen (`screen`) this answers" }),
    timeZone: answerTimeZoneSchema,
    usedHelp: lessonStepCheckInputSchema.shape.usedHelp,
  })
  .strict()
  .meta({ id: "BlockScreenAnswerInput" });

export type BlockScreenAnswerInput = z.infer<typeof blockScreenAnswerInputSchema>;
