import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { type AnswerExplanation, type TransactionClient, prisma, queryRows, sql } from "@zoonk/db";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";

export type AnswerExplanationTarget = { itemId: string } | { stepId: string };

type Answer = string | { spoken: string };

function explanationKey(answer: Answer): string {
  return typeof answer === "string" ? normalizeTypedAnswer(answer) : `spoken:${answer.spoken}`;
}

function getUniqueWhere({
  language,
  normalizedAnswer,
  target,
}: {
  language: string;
  normalizedAnswer: string;
  target: AnswerExplanationTarget;
}) {
  return "itemId" in target
    ? { itemId: target.itemId, language, normalizedAnswer }
    : { language, normalizedAnswer, stepId: target.stepId };
}

export async function findAnswerExplanation({
  answer,
  language,
  target,
}: {
  answer: Answer;
  language: string;
  target: AnswerExplanationTarget;
}): Promise<AnswerExplanation | null> {
  const normalizedAnswer = explanationKey(answer);

  if (!normalizedAnswer) {
    return null;
  }

  return prisma.orm.public.AnswerExplanation.where(
    getUniqueWhere({ language, normalizedAnswer, target }),
  ).first();
}

/**
 * Locks the row the explanation was written from while it's stored, so a fix that changes it
 * either waits for the insert and deletes it, or lands first and nothing is stored.
 */
async function holdsContent({
  target,
  targetContent,
  tx,
}: {
  target: AnswerExplanationTarget;
  targetContent: unknown;
  tx: TransactionClient;
}): Promise<boolean> {
  const content = JSON.stringify(targetContent);

  const rows = await queryRows(
    "itemId" in target
      ? sql`SELECT id FROM items WHERE id = ${target.itemId}::uuid AND content = ${content}::jsonb FOR SHARE`
      : sql`SELECT id FROM library_steps WHERE id = ${target.stepId}::uuid AND content = ${content}::jsonb FOR SHARE`,
    { id: "pg/text@1" },
    tx,
  );

  return rows.length > 0;
}

/**
 * Null when the question or step no longer holds `targetContent`, the content the explanation was
 * written from: a content fix changed it meanwhile, so the explanation may describe another key.
 */
export async function saveAnswerExplanation({
  answer,
  explanation,
  language,
  provenance,
  target,
  targetContent,
}: {
  answer: Answer;
  explanation: string;
  language: string;
  provenance: LibraryProvenance;
  target: AnswerExplanationTarget;
  targetContent: unknown;
}): Promise<AnswerExplanation | null> {
  const normalizedAnswer = explanationKey(answer);

  if (!normalizedAnswer) {
    throw new Error("A blank answer has no explanation to store.");
  }

  return prisma.transaction(async (tx) => {
    if (!(await holdsContent({ target, targetContent, tx }))) {
      return null;
    }

    await tx.orm.public.AnswerExplanation.createAndCount(
      [{ ...target, explanation, language, normalizedAnswer, ...toProvenanceData(provenance) }],
      { onConflict: "skip" },
    );

    return tx.orm.public.AnswerExplanation.where(
      getUniqueWhere({ language, normalizedAnswer, target }),
    ).firstOrThrow();
  });
}
