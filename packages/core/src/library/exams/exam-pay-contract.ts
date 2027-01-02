import { EXAM_PAY_PERIODS } from "@zoonk/ai/tasks/research/exam-pay-periods";
import { z } from "zod";

export const examPaySchema = z
  .object({
    amount: z.number().positive().meta({ description: "In the currency's main unit: 22921.71" }),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/u)
      .meta({ description: "An ISO 4217 code" }),
    per: z.enum(EXAM_PAY_PERIODS).meta({ description: "What the amount is paid for" }),
  })
  .meta({ id: "ExamPay" });

export type ExamPay = z.infer<typeof examPaySchema>;
