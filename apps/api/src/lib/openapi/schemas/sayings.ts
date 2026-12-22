import { SayingSource } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const sayingSchema = z
  .object({
    createdAt: z.iso.datetime(),
    goalId: uuidSchema()
      .nullable()
      .meta({ description: "The one goal it applies to; null when it applies to every goal" }),
    id: uuidSchema(),
    source: z
      .enum(SayingSource)
      .meta({ description: "Where the learner wrote it: onboarding, settings or the buddy" }),
    text: z.string().meta({ description: "The learner's own sentence, as they wrote it" }),
  })
  .meta({ id: "LearnerSaying" });

export const sayingResponseSchema = z
  .object({ saying: sayingSchema })
  .meta({ id: "SayingResponse" });

export const howYouLearnResponseSchema = z
  .object({ sayings: z.array(sayingSchema) })
  .meta({ id: "HowYouLearn" });
