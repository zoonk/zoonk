import { z } from "zod";

const MAX_KEY_LENGTH = 200;

export const planAdditionSchema = z
  .object({
    key: z
      .string()
      .min(1)
      .max(MAX_KEY_LENGTH)
      .meta({ description: "A row of the plan's `skipped`, or one lesson of a row's `items`" }),
  })
  .strict()
  .meta({ id: "PlanAddition" });
