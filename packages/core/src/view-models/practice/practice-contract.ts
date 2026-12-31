import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const countSchema = z
  .object({ count: z.int().nonnegative() })
  .meta({ description: "How many its page lists", id: "PracticeCount" });

export const practiceInputSchema = z
  .object({
    goalId: uuidSchema()
      .optional()
      .meta({ description: "One of the learner's goals; their current goal when left out" }),
  })
  .strict();

/** What a learner can practice besides what's next, each with its own page. */
export const practiceViewSchema = z
  .object({
    calls: countSchema
      .nullable()
      .meta({ description: "Finished calls. Null for a goal that isn't a language" }),
    exam: z
      .boolean()
      .optional()
      .meta({ description: "True when the goal is an exam, which has a page of its own" }),
    goalId: uuidSchema()
      .nullable()
      .meta({ description: "Null without a goal, when everything of the learner's is counted" }),
    lessons: countSchema
      .nullable()
      .meta({ description: "Finished lessons. Null while none is finished or saved" }),
    mindMaps: countSchema.meta({ description: "Maps ready to open, the learner's own included" }),
    mistakes: countSchema.meta({ description: "Mistakes still open that can be practiced" }),
    mock: z
      .object({
        minutes: z
          .int()
          .positive()
          .meta({ description: "How long the whole exam, or its day, takes" }),
      })
      .nullable()
      .meta({ description: "Null when there's no mock exam to take", id: "PracticeMock" }),
  })
  .meta({ id: "Practice" });

export type PracticeInput = z.infer<typeof practiceInputSchema>;
export type PracticeView = z.infer<typeof practiceViewSchema>;
