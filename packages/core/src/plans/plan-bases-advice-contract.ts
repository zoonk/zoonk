import { z } from "zod";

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
