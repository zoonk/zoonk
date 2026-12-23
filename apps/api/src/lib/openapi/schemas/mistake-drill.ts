import { mistakeRuleSchema } from "@zoonk/core/language/patterns/pattern-contract";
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
        rule: mistakeRuleSchema
          .pick({ contrast: true, id: true })
          .optional()
          .meta({
            description:
              "Set when several of the learner's mistakes share a rule: `title` and `ideas` name and explain it instead of the lesson, and these are its forms side by side",
          }),
        title: z.string(),
      })
      .nullable()
      .meta({ description: "The lesson to go over before the questions, for a content gap" }),
  })
  .meta({ id: "MistakeDrill" });
