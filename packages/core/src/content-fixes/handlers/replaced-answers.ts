import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { type Item, type TransactionClient } from "@zoonk/db";
import { z } from "zod";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { type FixContext } from "./fix-handler";

const text = z.string().trim().min(1);

/** By hand only: what people read after a wrong answer to the new question; null takes one out. */
export const replacedAnswersSchema = z.array(
  z.strictObject({ answer: text, explanation: text.nullable() }),
);

/**
 * What a company wrote for a question goes on with the one that takes its place, with what a person
 * changed in it now. The old one keeps its own, for whoever is still answering it.
 */
export async function moveCompanyAnswers(
  tx: TransactionClient,
  {
    answers,
    context: { fixId, now, writer },
    original,
    replacementId: itemId,
  }: {
    answers: z.infer<typeof replacedAnswersSchema>;
    context: FixContext;
    original: Pick<Item, "id" | "language">;
    replacementId: string;
  },
): Promise<void> {
  const written = await tx.answerExplanation.findMany({
    where: { itemId: original.id, model: COMPANY_WRITER },
  });

  const changed = new Map(
    answers.map(({ answer, explanation }) => [normalizeTypedAnswer(answer), explanation]),
  );

  const kept = written.filter((row) => !changed.has(row.normalizedAnswer));

  await tx.answerExplanation.createMany({
    data: [
      ...kept.map(({ createdAt: _createdAt, id: _id, ...row }) => ({ ...row, itemId })),
      ...[...changed].flatMap(([normalizedAnswer, explanation]) =>
        explanation === null
          ? []
          : [
              {
                explanation,
                generatedAt: now,
                itemId,
                language: original.language,
                model: writer,
                normalizedAnswer,
                promptVersion: "replace",
                runId: fixId,
              },
            ],
      ),
    ],
  });
}
