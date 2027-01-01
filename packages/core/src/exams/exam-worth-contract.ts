import { z } from "zod";

export const examWorthSchema = z
  .array(
    z
      .object({
        name: z.string(),
        questions: z
          .int()
          .positive()
          .nullable()
          .meta({
            description: "How many questions the notice says it has; null when it doesn't say",
          }),
        share: z
          .number()
          .min(0)
          .meta({ description: "What it counts beside the others, such as 0.4 beside 0.1" }),
      })
      .meta({ id: "ExamSubjectWorth" }),
  )
  .meta({
    description:
      "What the exam's subjects count, the most first, which is where a plan starts. Empty when the notice doesn't say it of every subject, or when they all count the same",
  });

export type ExamWorth = z.infer<typeof examWorthSchema>;
