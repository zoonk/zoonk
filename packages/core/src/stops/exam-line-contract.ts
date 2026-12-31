import { z } from "zod";

export const examLineSchema = z
  .object({
    daysLeft: z
      .int()
      .nonnegative()
      .meta({ description: "Whole days until it, in the learner's zone; 0 on the day" }),
    estimated: z
      .boolean()
      .meta({ description: "The date is the exam's likely day, not a confirmed one" }),
    name: z.string(),
  })
  .nullable()
  .meta({ description: "The goal's exam in its last 30 days; null outside them" });
