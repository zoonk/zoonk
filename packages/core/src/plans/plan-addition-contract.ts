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
          "Undoes a stop skipped with the same `scope`: `key` is that stop's, and every lesson that skip took off its topic comes back",
      }),
  })
  .strict()
  .meta({ id: "PlanAddition" });

export type PlanAddition = z.infer<typeof planAdditionSchema>;
