import { MISTAKE_DRILL_KINDS } from "@zoonk/core/mistakes/mistake-drills";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const mistakeDrillSchema = z
  .object({
    kind: z
      .enum(MISTAKE_DRILL_KINDS)
      .meta({
        description:
          "The practice the mistake's cause calls for: reteach (content gap: the lesson's idea first), readCarefully (misread: asked again like a retry), spotTheTrap (trap: only the trap matching a wrong answer is named), noGuessing (guess: an honest \"I'm not sure\" instead of a guess), retry (cause not known yet, or ran out of time: asked again without a clock)",
      }),
    lesson: z
      .object({
        id: uuidSchema(),
        ideas: z
          .array(z.string())
          .meta({ description: "The lesson's summary card, one idea each" }),
        title: z.string(),
      })
      .nullable()
      .meta({ description: "The lesson to go over before the questions, for a content gap" }),
  })
  .meta({ id: "MistakeDrill" });
