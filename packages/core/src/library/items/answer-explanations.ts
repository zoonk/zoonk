import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import {
  type AnswerExplanation,
  type Filter,
  type TransactionClient,
  db,
  foundRow,
  sql,
  tables,
} from "@zoonk/db";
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
  return (
    "itemId" in target
      ? { itemId: target.itemId, language, normalizedAnswer }
      : { language, normalizedAnswer, stepId: target.stepId }
  ) satisfies Filter<"answerExplanations">;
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

  return db.query.answerExplanations
    .findFirst({ where: getUniqueWhere({ language, normalizedAnswer, target }) })
    .then((row) => row ?? null);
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

  const { rows } = await tx.execute<{ id: string }>(
    "itemId" in target
      ? sql`SELECT id FROM items WHERE id = ${target.itemId}::uuid AND content = ${content}::jsonb FOR SHARE`
      : sql`SELECT id FROM library_steps WHERE id = ${target.stepId}::uuid AND content = ${content}::jsonb FOR SHARE`,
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

  return db.transaction(async (tx) => {
    if (!(await holdsContent({ target, targetContent, tx }))) {
      return null;
    }

    await tx
      .insert(tables.answerExplanations)
      .values([
        { ...target, explanation, language, normalizedAnswer, ...toProvenanceData(provenance) },
      ])
      .onConflictDoNothing();

    return tx.query.answerExplanations
      .findFirst({ where: getUniqueWhere({ language, normalizedAnswer, target }) })
      .then(foundRow);
  });
}
