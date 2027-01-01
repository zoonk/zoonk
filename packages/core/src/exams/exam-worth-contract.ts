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
      "What the exam's subjects count in a plan, the most first, which is where it starts. A subject whose own count the notice leaves out takes an even part of its test's, or what past exams asked. Empty when that isn't known of every subject, or when they all count the same",
  });

export type ExamWorth = z.infer<typeof examWorthSchema>;
