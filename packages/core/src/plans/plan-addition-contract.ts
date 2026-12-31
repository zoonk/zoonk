import { z } from "zod";

const MAX_KEY_LENGTH = 200;

export const planAdditionSchema = z
  .object({
    key: z
      .string()
      .min(1)
      .max(MAX_KEY_LENGTH)
      .meta({ description: "A row of the plan's `skipped`, or one lesson of a row's `items`" }),
    scope: z
      .literal("topic")
      .optional()
      .meta({
        description:
          "Brings back all that left with a lesson: `key` is that lesson's, skipped with this `scope` or found known by a test, and every lesson of its topic or chapter counted as known with it comes back",
      }),
  })
  .strict()
  .meta({ id: "PlanAddition" });

export type PlanAddition = z.infer<typeof planAdditionSchema>;
