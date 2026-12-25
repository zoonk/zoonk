import { type TypedAnswerGrade } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { z } from "zod";

const gradeSchema = z.object({
  corrections: z.array(z.object({ right: z.string(), wrong: z.string() })),
  feedback: z.string().nullable(),
  isCorrect: z.boolean(),
  keyPoints: z.array(z.object({ met: z.boolean(), text: z.string() })).nullable(),
  method: z.enum(["exact", "typo", "rounded", "model"]),
  score: z.number(),
  spelling: z.string().nullable(),
}) satisfies z.ZodType<TypedAnswerGrade>;

/** `SharedGrade.grade` as stored. */
export function readSharedGrade(grade: unknown): TypedAnswerGrade | null {
  return gradeSchema.safeParse(grade).data ?? null;
}
