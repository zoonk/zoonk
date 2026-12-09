import { z } from "zod";

export const planBasesAdviceSchema = z
  .object({
    daysLeft: z
      .int()
      .nullable()
      .meta({ description: "Days until the goal's date; null without one" }),
    ready: z
      .boolean()
      .meta({ description: "False while the plan is being built: ask again in a few seconds" }),
    recommended: z
      .enum(["deep", "essential", "quick"])
      .nullable()
      .meta({
        description:
          "deep: every lesson of each base, since the learner's time covers everything with every base in depth; quick: a quick lesson for each, the date being close; essential: each base's core. Null while not ready",
      }),
  })
  .meta({ id: "PlanBasesAdvice" });

export type PlanBasesAdvice = z.infer<typeof planBasesAdviceSchema>;

export const pathBasesAdviceSchema = z
  .object({
    ready: z.boolean(),
    recommended: z
      .literal("essential")
      .nullable()
      .meta({
        description: "The first lessons of each base, or null while the plan is being built",
      }),
  })
  .meta({ id: "PathBasesAdvice" });

export type PathBasesAdvice = z.infer<typeof pathBasesAdviceSchema>;
